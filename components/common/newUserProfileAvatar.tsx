import React, { useEffect, useMemo, useState } from 'react';
import { Image, Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import {
  getAvatarFrameConfig,
  resolveUserAvatar,
  ResolvedUserAvatar,
} from '@/services/newProfileAvatarRules';

export interface NewUserProfileAvatarProps {
  avatarUrl?: string | null;
  gender?: string | null;
  size?: number;
  showGlow?: boolean;
  borderWidth?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const processedCutoutCache = new Map<string, string>();
const inFlightCutouts = new Map<string, Promise<string | null>>();

/**
 * Isolates the character from its outer checkerboard or studio-grey backdrop
 * strictly via border-seeded flood fill on Web canvas so the exact uploaded 3D
 * character sits cleanly over the emerald-green circular backdrop without
 * altering a single character pixel.
 */
function buildCutoutDataUrlWeb(uri: string, kind: 'male' | 'female'): Promise<string | null> {
  if (Platform.OS !== 'web' || typeof document === 'undefined' || typeof window === 'undefined') {
    return Promise.resolve(null);
  }
  const cacheKey = `${kind}:${uri}`;
  const cached = processedCutoutCache.get(cacheKey);
  if (cached) return Promise.resolve(cached);

  const existing = inFlightCutouts.get(cacheKey);
  if (existing) return existing;

  const task = new Promise<string | null>((resolve) => {
    try {
      const img = new window.Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const nw = img.naturalWidth || img.width;
          const nh = img.naturalHeight || img.height;
          if (!nw || !nh) {
            resolve(null);
            return;
          }

          const frame = getAvatarFrameConfig(kind);
          const cropSize = Math.min(nw, nh, Math.round(nw * frame.widthFraction));
          const sx = Math.max(0, Math.min(nw - cropSize, Math.round(nw * frame.centerX - cropSize / 2)));
          const sy = Math.max(0, Math.min(nh - cropSize, Math.round(nh * frame.topY)));

          const outSize = 256;
          const canvas = document.createElement('canvas');
          canvas.width = outSize;
          canvas.height = outSize;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }

          // Slightly inset so the top of the character's hair/bun has breathing room inside the circle
          const topPad = kind === 'female' ? 4 : 8;
          const drawSize = outSize - topPad;
          const drawX = Math.round((outSize - drawSize) / 2);
          ctx.drawImage(img, sx, sy, cropSize, cropSize, drawX, topPad, drawSize, drawSize);

          const imageData = ctx.getImageData(0, 0, outSize, outSize);
          const data = imageData.data;
          const total = outSize * outSize;
          const visited = new Uint8Array(total);
          const isBg = new Uint8Array(total);

          // Precompute per-row studio backdrop reference color from left & right border pixels
          const rowRefR = new Float32Array(outSize);
          const rowRefG = new Float32Array(outSize);
          const rowRefB = new Float32Array(outSize);
          if (frame.backdropMode === 'studio_gray') {
            for (let y = 0; y < outSize; y++) {
              const leftIdx = (y * outSize + Math.max(drawX + 2, 2)) * 4;
              const rightIdx = (y * outSize + Math.min(drawX + drawSize - 3, outSize - 3)) * 4;
              const aL = data[leftIdx + 3];
              const aR = data[rightIdx + 3];
              if (aL > 200 && aR > 200) {
                rowRefR[y] = (data[leftIdx] + data[rightIdx]) * 0.5;
                rowRefG[y] = (data[leftIdx + 1] + data[rightIdx + 1]) * 0.5;
                rowRefB[y] = (data[leftIdx + 2] + data[rightIdx + 2]) * 0.5;
              } else {
                rowRefR[y] = 128;
                rowRefG[y] = 126;
                rowRefB[y] = 114;
              }
            }
          }

          const matchesBackdrop = (x: number, y: number): boolean => {
            const i = (y * outSize + x) * 4;
            const a = data[i + 3];
            if (a < 16) return true;
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];

            if (frame.backdropMode === 'checkerboard') {
              const maxC = Math.max(r, g, b);
              const minC = Math.min(r, g, b);
              const sat = maxC - minC;
              const lum = (r + g + b) / 3;
              // Checkerboard squares are light neutral grey (~190) or white (~255)
              return sat <= 20 && lum >= 165;
            }

            // Studio warm-grey backdrop for the male 3D character:
            // stays clear of dark hair, peach skin (r - b > 30), and cool slate-blue hoodie (b > r + 6)
            const dr = r - rowRefR[y];
            const dg = g - rowRefG[y];
            const db = b - rowRefB[y];
            const dist = Math.sqrt(dr * dr + dg * dg + db * db);
            const warmTint = r - b;
            return dist <= 36 && warmTint >= -6 && warmTint <= 28;
          };

          const queue = new Int32Array(total);
          let head = 0;
          let tail = 0;

          const enqueueIfBg = (x: number, y: number) => {
            if (x < 0 || x >= outSize || y < 0 || y >= outSize) return;
            const pos = y * outSize + x;
            if (visited[pos]) return;
            if (matchesBackdrop(x, y)) {
              visited[pos] = 1;
              isBg[pos] = 1;
              queue[tail++] = pos;
            }
          };

          // Seed BFS strictly from top, left, and right edges (never bottom)
          // so enclosed white areas like eyes and white shirt collar stay 100% untouched.
          for (let x = 0; x < outSize; x++) {
            enqueueIfBg(x, 0);
            enqueueIfBg(x, topPad);
          }
          for (let y = 0; y < outSize; y++) {
            enqueueIfBg(0, y);
            enqueueIfBg(outSize - 1, y);
            enqueueIfBg(drawX, y);
            enqueueIfBg(drawX + drawSize - 1, y);
          }

          while (head < tail) {
            const pos = queue[head++];
            const x = pos % outSize;
            const y = (pos - x) / outSize;
            if (x > 0) enqueueIfBg(x - 1, y);
            if (x < outSize - 1) enqueueIfBg(x + 1, y);
            if (y > 0) enqueueIfBg(x, y - 1);
            if (y < outSize - 1) enqueueIfBg(x, y + 1);
          }

          // Clear outer background pixels
          for (let pos = 0; pos < total; pos++) {
            if (isBg[pos]) {
              data[pos * 4 + 3] = 0;
            }
          }

          // Subtle 1-pixel fringe feathering to eliminate JPEG checkerboard/studio halo
          for (let y = 1; y < outSize - 1; y++) {
            for (let x = 1; x < outSize - 1; x++) {
              const pos = y * outSize + x;
              if (isBg[pos]) continue;
              const bgNeighbors =
                isBg[pos - 1] +
                isBg[pos + 1] +
                isBg[pos - outSize] +
                isBg[pos + outSize];
              if (bgNeighbors === 0) continue;
              const i = pos * 4;
              const r = data[i];
              const g = data[i + 1];
              const b = data[i + 2];
              const sat = Math.max(r, g, b) - Math.min(r, g, b);
              const lum = (r + g + b) / 3;
              if (frame.backdropMode === 'checkerboard' && sat <= 28 && lum >= 155) {
                data[i + 3] = bgNeighbors >= 2 ? 0 : Math.round(data[i + 3] * 0.35);
              } else if (bgNeighbors >= 2) {
                data[i + 3] = Math.round(data[i + 3] * 0.65);
              }
            }
          }

          ctx.putImageData(imageData, 0, 0);
          const resultUrl = canvas.toDataURL('image/png');
          processedCutoutCache.set(cacheKey, resultUrl);
          resolve(resultUrl);
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = uri;
    } catch {
      resolve(null);
    }
  });

  inFlightCutouts.set(cacheKey, task);
  task.finally(() => inFlightCutouts.delete(cacheKey));
  return task;
}

export function NewUserProfileAvatar({
  avatarUrl,
  gender,
  size = 88,
  showGlow = true,
  borderWidth,
  style,
  testID,
}: NewUserProfileAvatarProps) {
  const resolved: ResolvedUserAvatar = useMemo(
    () => resolveUserAvatar({ avatarUrl, gender }),
    [avatarUrl, gender]
  );

  const [cutoutUri, setCutoutUri] = useState<string | null>(() => {
    if ((resolved.kind === 'male' || resolved.kind === 'female') && resolved.uri) {
      return processedCutoutCache.get(`${resolved.kind}:${resolved.uri}`) ?? null;
    }
    return null;
  });

  useEffect(() => {
    let active = true;
    if ((resolved.kind === 'male' || resolved.kind === 'female') && resolved.uri) {
      const cacheKey = `${resolved.kind}:${resolved.uri}`;
      const cached = processedCutoutCache.get(cacheKey);
      if (cached) {
        setCutoutUri(cached);
        return;
      }
      setCutoutUri(null);
      buildCutoutDataUrlWeb(resolved.uri, resolved.kind).then((processed) => {
        if (active && processed) {
          setCutoutUri(processed);
        }
      });
    } else {
      setCutoutUri(null);
    }
    return () => {
      active = false;
    };
  }, [resolved.kind, resolved.uri]);

  const effectiveBorderWidth =
    borderWidth ?? (size >= 72 ? 3.5 : size >= 44 ? 2.5 : 2);
  const innerSize = Math.max(16, size - effectiveBorderWidth * 2);
  const radius = size / 2;
  const innerRadius = innerSize / 2;

  const glowStyle: ViewStyle = showGlow
    ? Platform.OS === 'web'
      ? ({
          boxShadow:
            size >= 64
              ? '0 0 0 2px #FFFFFF, 0 0 24px rgba(16, 185, 129, 0.55), 0 8px 20px rgba(17, 24, 39, 0.16)'
              : '0 0 0 1.5px #FFFFFF, 0 0 14px rgba(16, 185, 129, 0.45), 0 3px 10px rgba(17, 24, 39, 0.12)',
        } as ViewStyle)
      : {
          shadowColor: '#10B981',
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.44,
          shadowRadius: size >= 64 ? 14 : 8,
          elevation: size >= 64 ? 8 : 5,
        }
    : {};

  const isNeutral = resolved.kind === 'neutral';
  const displayUri =
    resolved.kind === 'custom'
      ? resolved.uri
      : cutoutUri ?? resolved.uri;

  return (
    <View
      testID={testID ?? 'user-profile-avatar'}
      accessibilityRole="image"
      accessibilityLabel={resolved.label}
      style={[
        styles.outerRing,
        {
          width: size,
          height: size,
          borderRadius: radius,
          borderWidth: effectiveBorderWidth,
        },
        glowStyle,
        style,
      ]}
    >
      <View
        testID={`user-profile-avatar-${resolved.kind}`}
        style={[
          styles.innerCircle,
          {
            width: innerSize,
            height: innerSize,
            borderRadius: innerRadius,
          },
        ]}
      >
        <LinearGradient
          colors={
            isNeutral
              ? ['#64748B', '#475569']
              : ['#00B363', '#009A58', '#007C46']
          }
          start={{ x: 0.25, y: 0.1 }}
          end={{ x: 0.8, y: 0.95 }}
          style={StyleSheet.absoluteFill}
        />

        {isNeutral || !displayUri ? (
          <Ionicons
            name="person"
            size={Math.round(innerSize * 0.54)}
            color="#FFFFFF"
          />
        ) : resolved.kind === 'custom' ? (
          <Image
            source={{ uri: displayUri }}
            style={{
              width: innerSize,
              height: innerSize,
              borderRadius: innerRadius,
            }}
            resizeMode="cover"
          />
        ) : cutoutUri ? (
          <Image
            source={{ uri: cutoutUri }}
            style={{
              width: innerSize,
              height: innerSize,
              borderRadius: innerRadius,
            }}
            resizeMode="cover"
          />
        ) : (
          // Non-web / pre-cutout head-and-shoulders framing fallback using the exact uploaded asset
          <Image
            source={{ uri: displayUri }}
            style={
              resolved.kind === 'male'
                ? {
                    width: innerSize * 1.9,
                    height: innerSize * 2.85,
                    position: 'absolute',
                    top: -innerSize * 0.04,
                  }
                : {
                    width: innerSize * 1.28,
                    height: innerSize * 1.98,
                    position: 'absolute',
                    top: -innerSize * 0.02,
                  }
            }
            resizeMode="cover"
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerRing: {
    borderColor: '#FFFFFF',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  innerCircle: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
});

export default NewUserProfileAvatar;
