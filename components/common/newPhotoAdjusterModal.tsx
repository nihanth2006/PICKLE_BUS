import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { CustomerThemePalette } from '@/components/common/newCustomerThemeCanvas';

export interface NewPhotoAdjusterModalProps {
  visible: boolean;
  imageUri: string | null;
  onCancel: () => void;
  onSave: (croppedDataUrl: string) => Promise<void> | void;
}

export function NewPhotoAdjusterModal({
  visible,
  imageUri,
  onCancel,
  onSave,
}: NewPhotoAdjusterModalProps) {
  const [scale, setScale] = useState<number>(1);
  const [offsetX, setOffsetX] = useState<number>(0);
  const [offsetY, setOffsetY] = useState<number>(0);
  const [saving, setSaving] = useState<boolean>(false);

  const draggingRef = useRef<boolean>(false);
  const startPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const startOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const handleReset = () => {
    setScale(1);
    setOffsetX(0);
    setOffsetY(0);
  };

  const handleZoomIn = () => {
    setScale((prev) => Math.min(3.5, Number((prev + 0.25).toFixed(2))));
  };

  const handleZoomOut = () => {
    setScale((prev) => Math.max(0.5, Number((prev - 0.25).toFixed(2))));
  };

  const handleMouseDown = (e: any) => {
    draggingRef.current = true;
    const clientX = e.nativeEvent?.clientX ?? e.clientX ?? 0;
    const clientY = e.nativeEvent?.clientY ?? e.clientY ?? 0;
    startPosRef.current = { x: clientX, y: clientY };
    startOffsetRef.current = { x: offsetX, y: offsetY };
  };

  const handleMouseMove = (e: any) => {
    if (!draggingRef.current) return;
    const clientX = e.nativeEvent?.clientX ?? e.clientX ?? 0;
    const clientY = e.nativeEvent?.clientY ?? e.clientY ?? 0;
    const dx = clientX - startPosRef.current.x;
    const dy = clientY - startPosRef.current.y;
    setOffsetX(startOffsetRef.current.x + dx);
    setOffsetY(startOffsetRef.current.y + dy);
  };

  const handleMouseUp = () => {
    draggingRef.current = false;
  };

  const handleTouchStart = (e: any) => {
    const touch = e.nativeEvent?.touches?.[0];
    if (!touch) return;
    draggingRef.current = true;
    startPosRef.current = { x: touch.clientX, y: touch.clientY };
    startOffsetRef.current = { x: offsetX, y: offsetY };
  };

  const handleTouchMove = (e: any) => {
    if (!draggingRef.current) return;
    const touch = e.nativeEvent?.touches?.[0];
    if (!touch) return;
    const dx = touch.clientX - startPosRef.current.x;
    const dy = touch.clientY - startPosRef.current.y;
    setOffsetX(startOffsetRef.current.x + dx);
    setOffsetY(startOffsetRef.current.y + dy);
  };

  const handleTouchEnd = () => {
    draggingRef.current = false;
  };

  const handleSaveCropped = async () => {
    if (!imageUri) return;
    setSaving(true);
    try {
      if (Platform.OS === 'web' && typeof document !== 'undefined' && typeof Image !== 'undefined') {
        const croppedUrl = await new Promise<string>((resolve, reject) => {
          const img = new window.Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            try {
              const canvasSize = 320;
              const canvas = document.createElement('canvas');
              canvas.width = 256;
              canvas.height = 256;
              const ctx = canvas.getContext('2d');
              if (!ctx) {
                reject(new Error('Canvas context unavailable'));
                return;
              }

              // Draw circular clipping mask for final saved avatar
              ctx.beginPath();
              ctx.arc(128, 128, 128, 0, Math.PI * 2, true);
              ctx.closePath();
              ctx.clip();

              ctx.fillStyle = '#059669';
              ctx.fillRect(0, 0, 256, 256);

              const imgW = img.naturalWidth || img.width || 300;
              const imgH = img.naturalHeight || img.height || 300;
              const baseScale = Math.max(canvasSize / imgW, canvasSize / imgH);
              const totalScale = baseScale * scale;

              const drawW = imgW * totalScale;
              const drawH = imgH * totalScale;

              const centerX = 128 + (offsetX * (256 / canvasSize));
              const centerY = 128 + (offsetY * (256 / canvasSize));

              const drawX = centerX - drawW / 2;
              const drawY = centerY - drawH / 2;

              ctx.drawImage(img, drawX, drawY, drawW, drawH);

              const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
              resolve(dataUrl);
            } catch (err) {
              reject(err);
            }
          };
          img.onerror = () => reject(new Error('Unable to load source image for cropping'));
          img.src = imageUri;
        });

        await onSave(croppedUrl);
      } else {
        await onSave(imageUri);
      }
    } finally {
      setSaving(false);
    }
  };

  if (!visible || !imageUri) return null;

  const previewSize = 260;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => !saving && onCancel()}
    >
      <Pressable
        style={styles.backdrop}
        onPress={() => {
          if (!saving) onCancel();
        }}
      >
        <Pressable
          style={[styles.modalCard, WebGlassStyle.elevated(28)]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.headerRow}>
            <Text style={styles.title}>Adjust Your Profile Photo</Text>
            <Pressable
              onPress={() => !saving && onCancel()}
              style={styles.closeBtn}
              accessibilityLabel="Close adjuster"
            >
              <Ionicons name="close" size={18} color={CustomerThemePalette.ink} />
            </Pressable>
          </View>
          <Text style={styles.subtitle}>
            Move and zoom your photo to choose how it appears inside the circular frame.
          </Text>

          {/* Interactive Crop Viewport */}
          <View
            style={[styles.cropContainer, { width: previewSize, height: previewSize }]}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          >
            {/* Draggable & Scalable Image */}
            <View
              style={[
                styles.imageWrapper,
                {
                  transform: [
                    { translateX: offsetX },
                    { translateY: offsetY },
                    { scale: scale },
                  ],
                },
              ]}
            >
              <img
                src={imageUri}
                alt="Profile preview"
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  pointerEvents: 'none',
                }}
              />
            </View>

            {/* Darkened Outer Mask with Circular Cutout Effect */}
            <View pointerEvents="none" style={styles.circularOverlayFrame}>
              <View style={styles.emeraldBorderRing} />
            </View>
          </View>

          {/* Zoom and Reset Controls */}
          <View style={styles.controlsRow}>
            <Pressable
              disabled={saving}
              onPress={handleZoomOut}
              style={styles.controlBtn}
              accessibilityLabel="Zoom out"
            >
              <Ionicons name="remove" size={18} color="#047857" />
            </Pressable>

            <View style={styles.zoomLabelBox}>
              <Text style={styles.zoomLabelText}>{Math.round(scale * 100)}%</Text>
            </View>

            <Pressable
              disabled={saving}
              onPress={handleZoomIn}
              style={styles.controlBtn}
              accessibilityLabel="Zoom in"
            >
              <Ionicons name="add" size={18} color="#047857" />
            </Pressable>

            <Pressable
              disabled={saving}
              onPress={handleReset}
              style={styles.resetBtn}
              accessibilityLabel="Reset position and zoom"
            >
              <Ionicons name="refresh-outline" size={14} color="#334155" />
              <Text style={styles.resetBtnText}>Reset</Text>
            </Pressable>
          </View>

          {/* Action Buttons */}
          <View style={styles.actionsRow}>
            <Pressable
              disabled={saving}
              onPress={() => !saving && onCancel()}
              style={styles.cancelBtn}
            >
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>

            <Pressable
              disabled={saving}
              onPress={handleSaveCropped}
              style={styles.saveBtn}
            >
              {saving ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="checkmark-circle-outline" size={17} color="#FFFFFF" />
                  <Text style={styles.saveBtnText}>Save profile photo</Text>
                </>
              )}
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#FFFFFF',
    borderRadius: 26,
    padding: 20,
    alignItems: 'center',
    gap: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  headerRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 20,
    color: CustomerThemePalette.ink,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  subtitle: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: CustomerThemePalette.inkMuted,
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: 10,
  },
  cropContainer: {
    position: 'relative',
    borderRadius: 130,
    overflow: 'hidden',
    backgroundColor: '#1E293B',
    cursor: 'grab',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  imageWrapper: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  circularOverlayFrame: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 130,
    borderWidth: 4,
    borderColor: '#059669',
    backgroundColor: 'rgba(0,0,0,0.12)',
    boxShadow: 'inset 0 0 16px rgba(5, 150, 105, 0.45)',
  },
  emeraldBorderRing: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 126,
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    width: '100%',
  },
  controlBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomLabelBox: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    minWidth: 64,
    alignItems: 'center',
  },
  zoomLabelText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: '#334155',
  },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 14,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  resetBtnText: {
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: '#334155',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    marginTop: 4,
  },
  cancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: Radii.pill,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontFamily: Fonts.sansMedium,
    fontSize: 13,
    color: '#475569',
  },
  saveBtn: {
    flex: 1.4,
    height: 44,
    borderRadius: Radii.pill,
    backgroundColor: '#059669',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
  },
  saveBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: '#FFFFFF',
  },
});

export default NewPhotoAdjusterModal;
