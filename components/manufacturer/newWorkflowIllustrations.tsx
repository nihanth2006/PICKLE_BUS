import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, {
  Circle,
  Ellipse,
  G,
  Line,
  Path,
  Rect,
  Text as SvgText,
} from 'react-native-svg';

export type WorkflowIllustrationKey =
  | 'supplier'
  | 'receiving'
  | 'raw_stock'
  | 'recipe'
  | 'production'
  | 'preservation'
  | 'quality'
  | 'explore';

export function NewLeafSprigIcon({ flipped = false, size = 34 }: { flipped?: boolean; size?: number }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      style={flipped ? { transform: [{ scaleX: -1 }] } : undefined}
    >
      <Path
        d="M8 34 C12 24, 20 14, 34 6"
        stroke="#0E6626"
        strokeWidth="2.4"
        strokeLinecap="round"
        fill="none"
      />
      <Path
        d="M15 24 C8 20, 8 12, 17 12 C19 17, 18 21, 15 24 Z"
        fill="#2E8B3D"
        stroke="#0E6626"
        strokeWidth="1.2"
      />
      <Path
        d="M23 17 C27 11, 35 12, 34 20 C29 21, 25 20, 23 17 Z"
        fill="#399F47"
        stroke="#0E6626"
        strokeWidth="1.2"
      />
      <Path
        d="M24 11 C19 6, 23 2, 31 5 C29 9, 27 10, 24 11 Z"
        fill="#4CB856"
        stroke="#0E6626"
        strokeWidth="1.1"
      />
    </Svg>
  );
}

/**
 * Rich traditional vector illustrations mirroring all 8 stages of the attached workflow reference.
 */
export function NewWorkflowStageIllustration({
  type,
  size = 58,
}: {
  type: WorkflowIllustrationKey;
  size?: number;
}) {
  switch (type) {
    case 'supplier':
      // Burlap spice sacks with red chillies and golden turmeric powder
      return (
        <Svg width={size} height={size * 0.86} viewBox="0 0 64 56">
          <Ellipse cx="32" cy="50" rx="26" ry="4" fill="rgba(6, 77, 32, 0.14)" />
          {/* Rear Burlap Sack (Red Chillies) */}
          <Path
            d="M12 24 C10 38, 12 48, 26 48 C38 48, 40 38, 37 24 C34 21, 16 21, 12 24 Z"
            fill="#C7924F"
            stroke="#7A4F21"
            strokeWidth="1.6"
          />
          <Path
            d="M14 23 C18 16, 32 15, 36 23 C31 27, 19 27, 14 23 Z"
            fill="#C92A1D"
          />
          <Path d="M18 20 Q24 14 31 21" stroke="#8C140E" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <Path d="M15 23 Q21 18 28 24" stroke="#E04F35" strokeWidth="1.8" strokeLinecap="round" fill="none" />
          {/* Front Small Turmeric Sack */}
          <Path
            d="M34 33 C32 42, 34 49, 44 49 C54 49, 55 42, 53 33 C50 31, 37 31, 34 33 Z"
            fill="#D4A362"
            stroke="#7A4F21"
            strokeWidth="1.5"
          />
          <Path d="M36 32 C39 24, 49 24, 51 32 Z" fill="#F2B118" />
          <Path d="M40 30 Q43 26 47 30" stroke="#D97706" strokeWidth="1.4" fill="none" />
        </Svg>
      );

    case 'receiving':
      // Stacked delivery cartons with green check badge
      return (
        <Svg width={size} height={size * 0.86} viewBox="0 0 64 56">
          <Ellipse cx="30" cy="50" rx="24" ry="3.8" fill="rgba(6, 77, 32, 0.14)" />
          {/* Left Box */}
          <Rect x="8" y="30" width="22" height="18" rx="2" fill="#D59A54" stroke="#7A4E1D" strokeWidth="1.4" />
          <Line x1="8" y1="36" x2="30" y2="36" stroke="#A06B30" strokeWidth="1.2" />
          {/* Right Tall Stack */}
          <Rect x="24" y="13" width="22" height="16" rx="2" fill="#E3AD6A" stroke="#7A4E1D" strokeWidth="1.4" />
          <Rect x="24" y="29" width="24" height="19" rx="2" fill="#C98A42" stroke="#7A4E1D" strokeWidth="1.4" />
          <Rect x="32" y="13" width="6" height="8" fill="#B77933" />
          <Rect x="33" y="29" width="6" height="8" fill="#A06526" />
          {/* Green Verified Check Badge */}
          <Circle cx="48" cy="40" r="10.5" fill="#0E6626" stroke="#D4AF37" strokeWidth="1.8" />
          <Path
            d="M43 40 L46.5 43.5 L53.5 36.5"
            stroke="#FFFFFF"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </Svg>
      );

    case 'raw_stock':
      // Godown shelf warehouse with grain sacks
      return (
        <Svg width={size} height={size * 0.86} viewBox="0 0 64 56">
          <Ellipse cx="32" cy="51" rx="27" ry="3.5" fill="rgba(6, 77, 32, 0.14)" />
          {/* Roof */}
          <Path
            d="M6 20 L32 6 L58 20 Z"
            fill="#C78C36"
            stroke="#784E15"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <Circle cx="32" cy="14" r="2.2" fill="#FDE68A" />
          {/* Structure */}
          <Rect x="10" y="20" width="44" height="29" fill="#5E4325" stroke="#3F2B14" strokeWidth="1.4" />
          <Line x1="10" y1="34" x2="54" y2="34" stroke="#B6803A" strokeWidth="2.5" />
          {/* Sacks on shelves */}
          {[14, 24, 34, 44].map((x) => (
            <G key={`top-${x}`}>
              <Rect x={x} y="23" width="7.5" height="9.5" rx="3" fill="#E3C493" stroke="#967443" strokeWidth="1" />
              <Rect x={x} y="37" width="7.5" height="10" rx="3" fill="#DDB87E" stroke="#967443" strokeWidth="1" />
            </G>
          ))}
        </Svg>
      );

    case 'recipe':
      // Open traditional pickle recipe book with jar illustration
      return (
        <Svg width={size} height={size * 0.86} viewBox="0 0 64 56">
          <Ellipse cx="32" cy="50" rx="25" ry="3.8" fill="rgba(6, 77, 32, 0.14)" />
          {/* Book cover */}
          <Path d="M7 14 L32 18 L57 14 L57 46 L32 49 L7 46 Z" fill="#7D2918" stroke="#4D170C" strokeWidth="1.5" />
          {/* Left Page */}
          <Path d="M10 12 L31 16 L31 45 L10 42 Z" fill="#FFFDF4" stroke="#D1C7B2" strokeWidth="1.2" />
          {/* Right Page */}
          <Path d="M33 16 L54 12 L54 42 L33 45 Z" fill="#FAF4E4" stroke="#D1C7B2" strokeWidth="1.2" />
          {/* Text lines */}
          <SvgText x="13" y="23" fill="#064D20" fontSize="5.6" fontWeight="bold">Pickle</SvgText>
          <SvgText x="13" y="29" fill="#064D20" fontSize="5.2" fontWeight="bold">Recipe</SvgText>
          <Line x1="13" y1="34" x2="27" y2="35.5" stroke="#9CA3AF" strokeWidth="1.2" />
          <Line x1="13" y1="38" x2="25" y2="39" stroke="#9CA3AF" strokeWidth="1.2" />
          {/* Pickle jar drawing on right page */}
          <Rect x="39" y="22" width="10" height="13" rx="2.5" fill="#D9381E" stroke="#7A2210" strokeWidth="1" />
          <Rect x="40" y="19.5" width="8" height="3" rx="1" fill="#D4AF37" />
        </Svg>
      );

    case 'production':
      // Steel cooking kadai/pot with simmering spice & steam
      return (
        <Svg width={size} height={size * 0.86} viewBox="0 0 64 56">
          <Ellipse cx="32" cy="50" rx="22" ry="3.8" fill="rgba(6, 77, 32, 0.14)" />
          {/* Steam swirls */}
          <Path d="M22 18 Q19 13 23 8" stroke="#E28735" strokeWidth="1.8" strokeLinecap="round" fill="none" />
          <Path d="M32 16 Q29 10 33 5" stroke="#E28735" strokeWidth="1.8" strokeLinecap="round" fill="none" />
          <Path d="M42 18 Q39 13 43 8" stroke="#E28735" strokeWidth="1.8" strokeLinecap="round" fill="none" />
          {/* Wooden ladle */}
          <Line x1="36" y1="27" x2="54" y2="17" stroke="#A65E24" strokeWidth="3.2" strokeLinecap="round" />
          {/* Pot body */}
          <Path
            d="M12 26 L52 26 C52 43, 45 48, 32 48 C19 48, 12 43, 12 26 Z"
            fill="#9CA3AF"
            stroke="#4B5563"
            strokeWidth="1.5"
          />
          <Ellipse cx="32" cy="26" rx="20" ry="5" fill="#D1D5DB" stroke="#4B5563" strokeWidth="1.4" />
          {/* Simmering pickle mix */}
          <Ellipse cx="32" cy="26" rx="16.5" ry="3.6" fill="#D4351C" />
          {/* Handles */}
          <Path d="M12 29 C7 29, 7 34, 12 34" stroke="#374151" strokeWidth="2.2" fill="none" />
          <Path d="M52 29 C57 29, 57 34, 52 34" stroke="#374151" strokeWidth="2.2" fill="none" />
        </Svg>
      );

    case 'preservation':
      // Three traditional ceramic oil-seal barnis (jars) with cloth-tied lids
      return (
        <Svg width={size} height={size * 0.86} viewBox="0 0 64 56">
          <Ellipse cx="32" cy="50" rx="25" ry="3.8" fill="rgba(6, 77, 32, 0.14)" />
          {/* Back Barni */}
          <Path d="M25 22 C19 25, 19 42, 26 44 L38 44 C45 42, 45 25, 39 22 Z" fill="#9D4B1D" stroke="#5A280A" strokeWidth="1.4" />
          <Path d="M24 18 L40 18 L43 24 Q32 27 21 24 Z" fill="#F5DFB6" stroke="#B68B4B" strokeWidth="1.2" />
          <Line x1="25" y1="22" x2="39" y2="22" stroke="#7A491D" strokeWidth="1.8" />
          {/* Left Barni */}
          <Path d="M10 27 C5 31, 6 46, 13 48 L24 48 C30 46, 30 31, 25 27 Z" fill="#B85C24" stroke="#622D0D" strokeWidth="1.4" />
          <Path d="M10 23 L25 23 L27 28 Q17.5 31 8 28 Z" fill="#FAE6C2" stroke="#B68B4B" strokeWidth="1.2" />
          <Line x1="11" y1="27" x2="24" y2="27" stroke="#7A491D" strokeWidth="1.6" />
          {/* Right Small Barni */}
          <Path d="M39 30 C35 33, 35 47, 41 49 L52 49 C57 47, 57 33, 53 30 Z" fill="#C96B2B" stroke="#622D0D" strokeWidth="1.4" />
          <Path d="M40 26 L52 26 L54 31 Q46 33.5 38 31 Z" fill="#FAE6C2" stroke="#B68B4B" strokeWidth="1.2" />
          <Line x1="40" y1="30" x2="52" y2="30" stroke="#7A491D" strokeWidth="1.5" />
        </Svg>
      );

    case 'quality':
      // QC Checklist clipboard + Approved glass pickle jar
      return (
        <Svg width={size} height={size * 0.86} viewBox="0 0 64 56">
          <Ellipse cx="32" cy="50" rx="25" ry="3.8" fill="rgba(6, 77, 32, 0.14)" />
          {/* Clipboard */}
          <Rect x="8" y="10" width="27" height="36" rx="3" fill="#FFFDF6" stroke="#6B7280" strokeWidth="1.6" />
          <Rect x="16" y="7" width="11" height="5" rx="1.5" fill="#4B5563" />
          <SvgText x="14" y="21" fill="#064D20" fontSize="8" fontWeight="bold">QC</SvgText>
          {[26, 33, 40].map((y) => (
            <G key={y}>
              <Path d={`M12 ${y} L14 ${y + 2} L17 ${y - 2}`} stroke="#0E6626" strokeWidth="1.6" fill="none" strokeLinecap="round" />
              <Line x1="20" y1={y} x2="31" y2={y} stroke="#9CA3AF" strokeWidth="1.5" strokeLinecap="round" />
            </G>
          ))}
          {/* Pickle Jar */}
          <Rect x="37" y="19" width="19" height="27" rx="4.5" fill="#C8281A" stroke="#78190F" strokeWidth="1.4" />
          <Rect x="39" y="14" width="15" height="5.5" rx="2" fill="#D4AF37" stroke="#9C7A19" strokeWidth="1.1" />
          <Rect x="39.5" y="28" width="14" height="10" rx="1.5" fill="#FFF8E1" />
          <SvgText x="41" y="34.5" fill="#0E6626" fontSize="3.8" fontWeight="bold">APPROVED</SvgText>
        </Svg>
      );

    case 'explore':
      // Forest-green Customer Explore catalog tablet + circular sync badge
      return (
        <Svg width={size} height={size * 0.86} viewBox="0 0 64 56">
          <Ellipse cx="30" cy="51" rx="24" ry="3.5" fill="rgba(6, 77, 32, 0.14)" />
          {/* Tablet Bezel */}
          <Rect x="12" y="7" width="32" height="42" rx="4.5" fill="#064D20" stroke="#0E6626" strokeWidth="1.8" />
          <Rect x="15" y="11" width="26" height="33" rx="2" fill="#FFFDF4" />
          {/* 4 Mini Jar Thumbnails */}
          {[
            { x: 17, y: 14 },
            { x: 29, y: 14 },
            { x: 17, y: 28 },
            { x: 29, y: 28 },
          ].map((pos, i) => (
            <G key={i}>
              <Rect x={pos.x} y={pos.y} width="9.5" height="11" rx="2" fill="#FEF3C7" stroke="#D4AF37" strokeWidth="0.9" />
              <Rect x={pos.x + 2.2} y={pos.y + 2.5} width="5" height="6" rx="1.2" fill="#C8281A" />
              <Rect x={pos.x + 2.7} y={pos.y + 1.4} width="4" height="1.4" rx="0.5" fill="#D4AF37" />
            </G>
          ))}
          {/* Circular Forest-Green Sync Arrow Badge */}
          <Circle cx="46" cy="40" r="10.5" fill="#0E6626" stroke="#D4AF37" strokeWidth="1.8" />
          <Path
            d="M41.5 38 A5.2 5.2 0 0 1 50.2 37.5 M50.5 42 A5.2 5.2 0 0 1 41.8 42.5"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinecap="round"
            fill="none"
          />
          <Path d="M49.5 34.5 L51 38 L47.2 38" fill="#FFFFFF" />
          <Path d="M42.5 45.5 L41 42 L44.8 42" fill="#FFFFFF" />
        </Svg>
      );
  }
}

/**
 * Dotted green winding connector segment between step N and step N+1,
 * matching the signature winding dashed line in the attached workflow reference.
 */
export function NewWorkflowDottedConnector({ index }: { index: number }) {
  const curveLeft = index % 2 === 0;
  return (
    <View style={connectorStyles.wrap} pointerEvents="none">
      <Svg width="90" height="22" viewBox="0 0 90 22">
        <Path
          d={curveLeft ? 'M26 0 C26 14, 52 8, 52 22' : 'M52 0 C52 14, 26 8, 26 22'}
          stroke="#0E6626"
          strokeWidth="2.8"
          strokeDasharray="4 4"
          strokeLinecap="round"
          fill="none"
        />
      </Svg>
    </View>
  );
}

const connectorStyles = StyleSheet.create({
  wrap: {
    height: 22,
    paddingLeft: 4,
    justifyContent: 'center',
  },
});
