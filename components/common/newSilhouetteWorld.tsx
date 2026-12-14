import React from 'react';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  G,
  Line,
  LinearGradient,
  Path,
  Polygon,
  RadialGradient,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import {
  SPLASH_VIEW_WIDTH,
  SplashFrameState,
} from '@/services/newSplashTimeline';

interface NewSilhouetteWorldProps {
  frame: SplashFrameState;
  width: number;
  height: number;
}

const CREAM_BG = '#FFF3DF';
const INK = '#120C0A';
const MID_INK = '#241813';
const CHILLI_RED = '#A8161A';
const CHILLI_DARK = '#7F0E12';
const GOLD_ACCENT = '#F2B53A';
const LEAF_GREEN = '#5C8D3E';

const VIEW_W = SPLASH_VIEW_WIDTH; // 360

function SpokedWheel({
  cx,
  cy,
  r,
  angleDeg,
}: {
  cx: number;
  cy: number;
  r: number;
  angleDeg: number;
}) {
  return (
    <G transform={`translate(${cx}, ${cy}) rotate(${angleDeg})`}>
      <Circle cx={0} cy={0} r={r} fill={INK} />
      <Circle cx={0} cy={0} r={r * 0.62} fill={CREAM_BG} />
      <Circle cx={0} cy={0} r={r * 0.3} fill={INK} />
      <Line x1={-r * 0.6} y1={0} x2={r * 0.6} y2={0} stroke={INK} strokeWidth={2.2} />
      <Line x1={0} y1={-r * 0.6} x2={0} y2={r * 0.6} stroke={INK} strokeWidth={2.2} />
      <Line
        x1={-r * 0.42}
        y1={-r * 0.42}
        x2={r * 0.42}
        y2={r * 0.42}
        stroke={INK}
        strokeWidth={1.8}
      />
      <Line
        x1={-r * 0.42}
        y1={r * 0.42}
        x2={r * 0.42}
        y2={-r * 0.42}
        stroke={INK}
        strokeWidth={1.8}
      />
      <Circle cx={0} cy={0} r={r * 0.14} fill={CREAM_BG} />
    </G>
  );
}

function SilhouetteTree({
  x,
  y,
  scale = 1,
  fill = INK,
}: {
  x: number;
  y: number;
  scale?: number;
  fill?: string;
}) {
  return (
    <G transform={`translate(${x}, ${y}) scale(${scale})`}>
      <Path
        d="M-6,0 C-5,-18 -4,-34 -2,-52 L-18,-68 L-14,-72 L-2,-59 L0,-76 L4,-76 L4,-58 L18,-70 L21,-66 L6,-50 C7,-33 8,-18 10,0 Z"
        fill={fill}
      />
      <Circle cx={-22} cy={-74} r={17} fill={fill} />
      <Circle cx={-8} cy={-88} r={20} fill={fill} />
      <Circle cx={12} cy={-86} r={19} fill={fill} />
      <Circle cx={25} cy={-72} r={16} fill={fill} />
      <Circle cx={2} cy={-70} r={20} fill={fill} />
      <Circle cx={-28} cy={-62} r={11} fill={fill} />
      <Circle cx={32} cy={-61} r={10} fill={fill} />
    </G>
  );
}

function PickleJarSilhouette({
  x,
  y,
  scale = 1,
  fillProgress = 1,
  lidOpenProgress = 0,
}: {
  x: number;
  y: number;
  scale?: number;
  fillProgress?: number;
  lidOpenProgress?: number;
}) {
  const clampedFill = Math.max(0, Math.min(1, fillProgress));
  const clampedOpen = Math.max(0, Math.min(1, lidOpenProgress));
  const fillHeight = 20 * clampedFill;
  const lidLiftY = -clampedOpen * 10;
  const lidTiltDeg = clampedOpen * 26;
  const lidShiftX = clampedOpen * 6;
  return (
    <G transform={`translate(${x}, ${y}) scale(${scale})`}>
      <G transform={`translate(${lidShiftX}, ${lidLiftY}) rotate(${lidTiltDeg})`}>
        <Rect x={-9} y={-30} width={18} height={4.5} rx={2} fill={INK} />
      </G>
      <Rect x={-7} y={-25.5} width={14} height={4} fill={INK} />
      <Rect x={-11.5} y={-22} width={23} height={22} rx={5} fill={INK} />
      <Rect x={-8} y={-18} width={16} height={14} rx={2.5} fill={CREAM_BG} opacity={0.85} />
      <Rect
        x={-8}
        y={-4 - Math.min(14, fillHeight * 0.72)}
        width={16}
        height={Math.min(14, fillHeight * 0.72)}
        rx={2}
        fill={INK}
      />
      <Line x1={-7} y1={-24} x2={7} y2={-24} stroke={CREAM_BG} strokeWidth={1.1} />
    </G>
  );
}

export function NewSilhouetteWorld({ frame, width, height }: NewSilhouetteWorldProps) {
  // Adaptive vertical viewBox: guarantees 100% horizontal visibility (zero cropping on 19.5:9 tall phones)
  const safeW = Math.max(width, 320);
  const safeH = Math.max(height, 560);
  const viewH = Math.max(600, Math.min(820, Math.round((VIEW_W * safeH) / safeW)));
  const groundY = Math.round(viewH * 0.72);
  const headerTopY = Math.round(viewH * 0.16);

  const strideSin = Math.sin(frame.farmerStrideRad);
  const leftLegDeg = strideSin * 26;
  const rightLegDeg = -strideSin * 26;
  const basketBobY = Math.cos(frame.farmerStrideRad) * 1.6;

  // Manufacturer stirring ladle motion
  const stirArmDeg = Math.sin(frame.stirPhaseRad) * 12;
  const stirTipX = Math.sin(frame.stirPhaseRad) * 9;

  // Steam curls rising continuously
  const steam1Y = -frame.steamPhase * 34;
  const steam2Y = -((frame.steamPhase + 0.35) % 1) * 36;
  const steam3Y = -((frame.steamPhase + 0.7) % 1) * 32;
  const steam1Op = Math.sin(frame.steamPhase * Math.PI);
  const steam2Op = Math.sin(((frame.steamPhase + 0.35) % 1) * Math.PI);
  const steam3Op = Math.sin(((frame.steamPhase + 0.7) % 1) * Math.PI);

  // Exhaust smoke puff from tractor
  const smokePhase = (frame.elapsedMs / 850) % 1;
  const smokeOp = Math.sin(smokePhase * Math.PI) * 0.55;

  // Customer spoon & OK gesture
  const motherArmDeg = -18 + frame.spoonLift * 24;
  const fatherHandDeg = -8 + Math.sin(frame.elapsedMs / 240) * 9;

  // Flying birds gliding cleanly in open sky well below chapter typography
  const birdBaseY = Math.round((headerTopY + 75 + (groundY - 140)) / 2);
  const bird1X = -30 + frame.birdFlightProgress * 440;
  const bird2X = -78 + frame.birdFlightProgress * 410;
  const birdWing = Math.sin(frame.elapsedMs / 130) * 4.5;

  // Brand reveal framing flag
  const showBrand = frame.brandRevealProgress > 0.01;

  return (
    <Svg
      width={width}
      height={height}
      viewBox={`0 0 ${VIEW_W} ${viewH}`}
      preserveAspectRatio="xMidYMid meet"
    >
      <Defs>
        {/* Warm sunlit shadow-puppet parchment backdrop */}
        <RadialGradient id="shadowBackdrop" cx="50%" cy="42%" r="72%">
          <Stop offset="0%" stopColor="#FFFBF0" stopOpacity="1" />
          <Stop offset="58%" stopColor={CREAM_BG} stopOpacity="1" />
          <Stop offset="100%" stopColor="#F0D7B0" stopOpacity="1" />
        </RadialGradient>

        {/* Soft sunlit orb in the village sky */}
        <RadialGradient id="villageSun" cx="50%" cy="50%" r="50%">
          <Stop offset="0%" stopColor="#FFE1A8" stopOpacity="0.65" />
          <Stop offset="55%" stopColor="#FAD59A" stopOpacity="0.22" />
          <Stop offset="100%" stopColor={CREAM_BG} stopOpacity="0" />
        </RadialGradient>

        {/* Warm brush stroke wash behind chapter headers */}
        <LinearGradient id="brushWash" x1="0%" y1="0%" x2="100%" y2="0%">
          <Stop offset="0%" stopColor="#F5B942" stopOpacity="0.06" />
          <Stop offset="25%" stopColor="#F5B942" stopOpacity="0.34" />
          <Stop offset="75%" stopColor="#F29F3D" stopOpacity="0.28" />
          <Stop offset="100%" stopColor="#F5B942" stopOpacity="0.04" />
        </LinearGradient>
      </Defs>

      {/* 1. WARM IVORY CREAM CANVAS */}
      <Rect x={0} y={0} width={VIEW_W} height={viewH} fill="url(#shadowBackdrop)" />

      {/* Subtle shadow-theater inner frame line */}
      <Rect
        x={10}
        y={12}
        width={VIEW_W - 20}
        height={viewH - 24}
        rx={14}
        fill="none"
        stroke={INK}
        strokeOpacity={0.07}
        strokeWidth={1}
      />

      {/* Soft village sun glow drifting gently with parallax */}
      <Circle
        cx={275 - frame.farHillsX * 0.14}
        cy={groundY - 210}
        r={96}
        fill="url(#villageSun)"
      />

      {/* Atmospheric drifting birds in open mid-sky (never touching header text) */}
      <G opacity={0.72 * frame.worldFadeForBrand}>
        <Path
          d={`M${bird1X - 9},${birdBaseY + birdWing} Q${bird1X - 4},${birdBaseY - 6 - birdWing * 0.5} ${bird1X},${birdBaseY} Q${bird1X + 4},${birdBaseY - 6 - birdWing * 0.5} ${bird1X + 9},${birdBaseY + birdWing}`}
          fill="none"
          stroke={INK}
          strokeWidth={1.7}
          strokeLinecap="round"
        />
        <Path
          d={`M${bird2X - 7},${birdBaseY + 24 - birdWing * 0.8} Q${bird2X - 3},${birdBaseY + 19 + birdWing * 0.4} ${bird2X},${birdBaseY + 24} Q${bird2X + 3},${birdBaseY + 19 + birdWing * 0.4} ${bird2X + 7},${birdBaseY + 24 - birdWing * 0.8}`}
          fill="none"
          stroke={INK}
          strokeWidth={1.5}
          strokeLinecap="round"
        />
      </G>

      {/* 2. PARALLAX FAR HILLS LAYER (0.30x speed) */}
      <G
        transform={`translate(${-frame.farHillsX}, 0)`}
        opacity={0.9 * frame.worldFadeForBrand}
      >
        <Path
          d={`M-40,${groundY} Q60,${groundY - 50} 165,${groundY - 26} T380,${groundY - 34} T610,${groundY - 28} T840,${groundY - 44} T1080,${groundY - 26} L1080,${groundY} Z`}
          fill="#E9D3B1"
        />
        <Path
          d={`M-20,${groundY} Q110,${groundY - 32} 230,${groundY - 16} T470,${groundY - 22} T710,${groundY - 14} T1040,${groundY - 28} L1040,${groundY} Z`}
          fill="#DFC49B"
        />
      </G>

      {/* 3. PARALLAX MID-GROUND GROVES LAYER (0.65x speed) */}
      <G
        transform={`translate(${-frame.midTreesX}, 0)`}
        opacity={0.32 * frame.worldFadeForBrand}
      >
        <SilhouetteTree x={175} y={groundY + 2} scale={0.54} fill={MID_INK} />
        <SilhouetteTree x={218} y={groundY + 2} scale={0.42} fill={MID_INK} />
        <SilhouetteTree x={575} y={groundY + 2} scale={0.5} fill={MID_INK} />
        <SilhouetteTree x={890} y={groundY + 2} scale={0.56} fill={MID_INK} />
        <SilhouetteTree x={1220} y={groundY + 2} scale={0.48} fill={MID_INK} />
        <SilhouetteTree x={1480} y={groundY + 2} scale={0.52} fill={MID_INK} />
      </G>

      {/* 4. CONTINUOUS MAIN STORY PANORAMA (1.0x speed, World X: 0..2240) */}
      {frame.worldFadeForBrand > 0.005 && (
        <G
          transform={`translate(${-frame.cameraX}, 0)`}
          opacity={frame.worldFadeForBrand}
        >
          {/* ============================================================
              SCENE 1: SUPPLIER — Mango Orchard & Walking Farmer (x: 0..340)
              ============================================================ */}
          <G transform={`translate(34, ${groundY})`}>
            <Path
              d="M-12,0 C-10,-46 -6,-88 8,-132 C24,-158 58,-172 98,-178 L100,-171 C64,-164 34,-150 18,-126 C10,-86 12,-46 16,0 Z"
              fill={INK}
            />
            <Path d="M4,-118 C-16,-132 -32,-142 -44,-156 L-39,-160 C-26,-146 -10,-136 8,-126 Z" fill={INK} />
            <Circle cx={10} cy={-158} r={26} fill={INK} />
            <Circle cx={42} cy={-166} r={24} fill={INK} />
            <Circle cx={74} cy={-172} r={20} fill={INK} />
            <Circle cx={-20} cy={-152} r={22} fill={INK} />
            {/* Swaying hanging mangoes */}
            <G transform={`translate(56, -152) rotate(${frame.mangoBranchSwayDeg * 1.4})`}>
              <Line x1={0} y1={0} x2={0} y2={11} stroke={INK} strokeWidth={1.6} />
              <Path d="M0,10 C6,12 8,21 3,26 C-2,29 -7,24 -6,17 C-6,12 -3,10 0,10 Z" fill={INK} />
            </G>
            <G transform={`translate(82, -160) rotate(${-frame.mangoBranchSwayDeg * 1.2})`}>
              <Line x1={0} y1={0} x2={0} y2={10} stroke={INK} strokeWidth={1.5} />
              <Path d="M0,9 C5,11 7,19 2,23 C-2,26 -6,21 -5,15 C-5,11 -2,9 0,9 Z" fill={INK} />
            </G>
          </G>

          {/* Animated Walking Farmer Carrying Mango Basket */}
          <G transform={`translate(${frame.farmerX}, ${groundY + frame.farmerBobY})`}>
            <G transform={`translate(-3, -36) rotate(${rightLegDeg})`}>
              <Path d="M-4,0 L-10,20 L-16,35 L-7,36 L-1,21 L5,2 Z" fill={INK} />
            </G>
            <G transform={`translate(5, -36) rotate(${leftLegDeg})`}>
              <Path d="M-4,0 L5,19 L11,35 L20,35 L19,31 L14,31 L10,17 L5,0 Z" fill={INK} />
            </G>
            <Path d="M-12,-46 L11,-46 L14,-24 C6,-20 -5,-20 -14,-24 Z" fill={INK} />
            <Path
              d="M-8,-40 Q1,-34 10,-40 M-9,-32 Q2,-27 11,-33"
              fill="none"
              stroke={CREAM_BG}
              strokeWidth={1.3}
            />
            <Path d="M-11,-45 C-11,-66 -6,-77 3,-77 C11,-77 14,-66 12,-45 Z" fill={INK} />
            <Circle cx={4} cy={-86} r={9.5} fill={INK} />
            <Polygon points="12,-87 16,-84 12,-81" fill={INK} />
            <Path d="M-8,-90 C-9,-101 5,-106 15,-98 C17,-94 14,-89 10,-89 L-6,-88 Z" fill={INK} />
            <Path
              d="M-5,-94 Q4,-99 12,-94 M-4,-90 Q4,-94 11,-91"
              fill="none"
              stroke={CREAM_BG}
              strokeWidth={1.2}
            />
            <Path d="M4,-69 L20,-54 L32,-53 L31,-47 L16,-48 L1,-61 Z" fill={INK} />
            <G transform={`translate(34, ${-55 + basketBobY})`}>
              <Ellipse cx={-9} cy={-4} rx={6} ry={5} fill={INK} />
              <Ellipse cx={0} cy={-7} rx={6.5} ry={5.5} fill={INK} />
              <Ellipse cx={9} cy={-4} rx={6} ry={5} fill={INK} />
              <Ellipse cx={-4} cy={-10} rx={5.5} ry={4.5} fill={INK} />
              <Ellipse cx={6} cy={-9} rx={5.5} ry={4.5} fill={INK} />
              <Path d="M-18,-2 L18,-2 L12,15 L-12,15 Z" fill={INK} />
              <Line x1={-15} y1={3} x2={15} y2={3} stroke={CREAM_BG} strokeWidth={1.2} />
              <Line x1={-13} y1={9} x2={13} y2={9} stroke={CREAM_BG} strokeWidth={1.2} />
              <Line x1={-8} y1={-1} x2={-6} y2={14} stroke={CREAM_BG} strokeWidth={1.1} />
              <Line x1={0} y1={-1} x2={0} y2={14} stroke={CREAM_BG} strokeWidth={1.1} />
              <Line x1={8} y1={-1} x2={6} y2={14} stroke={CREAM_BG} strokeWidth={1.1} />
              <Line x1={18} y1={-15} x2={24} y2={-21} stroke={INK} strokeWidth={1.8} strokeLinecap="round" />
              <Line x1={22} y1={-7} x2={29} y2={-10} stroke={INK} strokeWidth={1.8} strokeLinecap="round" />
            </G>
          </G>

          {/* ============================================================
              SCENE 1->2 BRIDGE: Tractor & Ingredient Baskets (x: 392..566)
              ============================================================ */}
          <G transform={`translate(${frame.tractorX}, ${groundY + frame.tractorBounceY})`}>
            <G transform="translate(-56, 0)">
              <Rect x={14} y={-14} width={22} height={4} fill={INK} />
              <Rect x={-26} y={-24} width={44} height={12} rx={2} fill={INK} />
              <Path d="M-21,-24 L-5,-24 L-7,-36 L-19,-36 Z" fill={INK} />
              <Circle cx={-16} cy={-38} r={4.5} fill={INK} />
              <Circle cx={-10} cy={-39} r={4.5} fill={INK} />
              <Path d="M-1,-24 L15,-24 L13,-36 L1,-36 Z" fill={INK} />
              <Circle cx={4} cy={-38} r={4.5} fill={INK} />
              <Circle cx={10} cy={-39} r={4.5} fill={INK} />
              <SpokedWheel cx={-4} cy={-10} r={10} angleDeg={frame.tractorWheelDeg * 1.4} />
            </G>

            <Circle cx={-8} cy={-49} r={5.5} fill={INK} />
            <Path d="M-13,-43 L-3,-43 L-2,-29 L-14,-29 Z" fill={INK} />
            <Line x1={-4} y1={-39} x2={8} y2={-36} stroke={INK} strokeWidth={3} strokeLinecap="round" />
            <Line x1={9} y1={-28} x2={6} y2={-42} stroke={INK} strokeWidth={2.2} />
            <Line x1={3} y1={-43} x2={11} y2={-40} stroke={INK} strokeWidth={2.5} />

            <Path
              d="M-22,-22 L-22,-31 L-6,-31 L0,-36 L34,-36 C37,-36 39,-33 39,-30 L39,-14 L-22,-14 Z"
              fill={INK}
            />
            <Rect x={24} y={-55} width={3.8} height={20} rx={1.5} fill={INK} />
            <Circle
              cx={24 - smokePhase * 18}
              cy={-60 - smokePhase * 18}
              r={3.5 + smokePhase * 4}
              fill={INK}
              opacity={smokeOp}
            />
            <Circle
              cx={16 - smokePhase * 14}
              cy={-65 - smokePhase * 14}
              r={2.5 + smokePhase * 3}
              fill={INK}
              opacity={smokeOp * 0.7}
            />
            <SpokedWheel cx={-12} cy={-18} r={18} angleDeg={frame.tractorWheelDeg} />
            <SpokedWheel cx={29} cy={-11} r={11} angleDeg={frame.tractorWheelDeg * 1.65} />
          </G>

          {/* Village tree separating orchard & manufacturing unit */}
          <SilhouetteTree x={604} y={groundY} scale={0.74} />

          {/* ============================================================
              SCENE 2: MANUFACTURER — Village Shed, Woman Stirring & Jars (x: 658..1005)
              ============================================================ */}
          <G transform={`translate(658, ${groundY})`}>
            <Polygon points="-34,-46 34,-46 25,-66 -25,-66" fill={INK} />
            <Rect x={-26} y={-46} width={5} height={46} fill={INK} />
            <Rect x={21} y={-46} width={5} height={46} fill={INK} />
            <PickleJarSilhouette x={-12} y={0} scale={0.55} />
            <PickleJarSilhouette x={2} y={0} scale={0.55} />
            <PickleJarSilhouette x={14} y={0} scale={0.55} />
          </G>

          <G transform={`translate(845, ${groundY})`}>
            <Path
              d="M-130,-104 L0,-140 L130,-104 L126,-98 L0,-132 L-126,-98 Z"
              fill={INK}
            />
            <Line x1={-110} y1={-104} x2={110} y2={-104} stroke={INK} strokeWidth={3.5} />
            <Line x1={-60} y1={-104} x2={-42} y2={-122} stroke={INK} strokeWidth={2.5} />
            <Line x1={-60} y1={-104} x2={-22} y2={-126} stroke={INK} strokeWidth={2} />
            <Line x1={60} y1={-104} x2={42} y2={-122} stroke={INK} strokeWidth={2.5} />
            <Line x1={60} y1={-104} x2={22} y2={-126} stroke={INK} strokeWidth={2} />
            <Line x1={0} y1={-134} x2={0} y2={-104} stroke={INK} strokeWidth={2.8} />
            <Rect x={-114} y={-104} width={6} height={104} fill={INK} />
            <Rect x={108} y={-104} width={6} height={104} fill={INK} />

            {/* Swaying hanging village lamp */}
            <G transform={`translate(-86, -103) rotate(${frame.lanternSwayDeg})`}>
              <Line x1={0} y1={0} x2={0} y2={20} stroke={INK} strokeWidth={2} />
              <Path d="M-8,28 C-8,20 8,20 8,28 Z" fill={INK} />
              <Circle cx={0} cy={30} r={3} fill={GOLD_ACCENT} opacity={0.85} />
            </G>

            {/* Left ceramic pickle jars */}
            <PickleJarSilhouette x={-88} y={0} scale={0.86} />
            <PickleJarSilhouette x={-64} y={0} scale={0.86} />

            {/* Traditional Woman Artisan Stirring Pickle Cauldron */}
            <G transform="translate(-20, 0)">
              <Path d="M-24,0 C-22,-22 -16,-42 -8,-54 L12,-54 C14,-38 15,-18 12,0 Z" fill={INK} />
              <Path
                d="M-16,-24 Q-4,-18 8,-22 M-14,-44 L8,-26 M-6,-15 L-12,-2 M2,-15 L1,-2"
                fill="none"
                stroke={CREAM_BG}
                strokeWidth={1.3}
              />
              <Path d="M-14,-52 C-14,-70 -5,-80 5,-78 C13,-76 15,-64 11,-52 Z" fill={INK} />
              <Circle cx={3} cy={-88} r={11} fill={INK} />
              <Circle cx={-9} cy={-86} r={6.5} fill={INK} />
              <Circle cx={-7} cy={-86} r={2.8} fill={CREAM_BG} />
              <Circle cx={-10} cy={-89} r={1.8} fill={CREAM_BG} />
              <Circle cx={-10} cy={-83} r={1.8} fill={CREAM_BG} />
              <Polygon points="13,-89 17,-85 13,-83" fill={INK} />
              <G transform={`translate(7, -69) rotate(${stirArmDeg})`}>
                <Path d="M-2,-3 L23,8 L21,14 L-4,4 Z" fill={INK} />
                <Line
                  x1={19}
                  y1={8}
                  x2={34 + stirTipX * 0.4}
                  y2={42}
                  stroke={INK}
                  strokeWidth={3.4}
                  strokeLinecap="round"
                />
              </G>
            </G>

            {/* Traditional Wide Pickle Cauldron */}
            <G transform="translate(24, 0)">
              <Ellipse cx={0} cy={-26} rx={27} ry={5.5} fill={INK} />
              <Path d="M-24,-25 C-24,-6 -16,0 0,0 C16,0 24,-6 24,-25 Z" fill={INK} />
              <Ellipse cx={0} cy={-26} rx={22} ry={2.8} fill={CREAM_BG} opacity={0.4} />
              <Path
                d={`M-10,${-34 + steam1Y} Q-15,${-44 + steam1Y} -9,${-54 + steam1Y} T-11,${-72 + steam1Y}`}
                fill="none"
                stroke={INK}
                strokeWidth={2.2}
                strokeLinecap="round"
                opacity={steam1Op}
              />
              <Path
                d={`M1,${-36 + steam2Y} Q6,${-48 + steam2Y} 0,${-60 + steam2Y} T2,${-78 + steam2Y}`}
                fill="none"
                stroke={INK}
                strokeWidth={2.4}
                strokeLinecap="round"
                opacity={steam2Op}
              />
              <Path
                d={`M12,${-34 + steam3Y} Q7,${-44 + steam3Y} 13,${-54 + steam3Y} T11,${-70 + steam3Y}`}
                fill="none"
                stroke={INK}
                strokeWidth={2}
                strokeLinecap="round"
                opacity={steam3Op}
              />
            </G>

            {/* Right Filling Counter with 3 Jars + Tall Oil Bottle (ends cleanly at 845+158 = 1003) */}
            <G transform="translate(88, 0)">
              <Rect x={-24} y={-8} width={76} height={8} rx={3} fill={INK} />
              <Path d="M12,-8 L26,-8 L24,-40 L21,-48 L17,-48 L14,-40 Z" fill={INK} />
              <PickleJarSilhouette
                x={-11}
                y={-8}
                scale={0.82}
                fillProgress={Math.min(1, frame.jarFillProgress * 2.2)}
              />
              <PickleJarSilhouette
                x={12}
                y={-8}
                scale={0.82}
                fillProgress={Math.max(0, Math.min(1, (frame.jarFillProgress - 0.25) * 2.2))}
              />
              <PickleJarSilhouette
                x={35}
                y={-8}
                scale={0.82}
                fillProgress={Math.max(0, Math.min(1, (frame.jarFillProgress - 0.5) * 2.2))}
              />
              <G opacity={frame.jarFillProgress}>
                <Line x1={52} y1={-28} x2={58} y2={-38} stroke={INK} strokeWidth={2} strokeLinecap="round" />
                <Line x1={57} y1={-22} x2={65} y2={-28} stroke={INK} strokeWidth={2} strokeLinecap="round" />
                <Line x1={59} y1={-14} x2={66} y2={-16} stroke={INK} strokeWidth={2} strokeLinecap="round" />
              </G>
            </G>
          </G>

          {/* ============================================================
              SCENE 3: DELIVERY — Branded Truck, Dashed Trail & Village Home (x: 1055..1670)
              ============================================================ */}
          <SilhouetteTree x={1056} y={groundY} scale={0.9} />

          {/* Animated Delivery Truck (starts cleanly at x = 1165, cargo back at 1079) */}
          <G transform={`translate(${frame.truckX}, ${groundY + frame.truckBounceY})`}>
            {/* Speed motion lines trailing left */}
            <Line x1={-122} y1={-56} x2={-92} y2={-56} stroke={INK} strokeWidth={2} strokeLinecap="round" />
            <Line x1={-134} y1={-40} x2={-92} y2={-40} stroke={INK} strokeWidth={2.2} strokeLinecap="round" />
            <Line x1={-116} y1={-24} x2={-92} y2={-24} stroke={INK} strokeWidth={1.8} strokeLinecap="round" />

            {/* Cargo container box */}
            <Rect x={-86} y={-82} width={106} height={62} rx={5} fill={INK} />

            {/* Crisp Ivory Brand Mark Cutout inside Cargo Box (spaced cleanly) */}
            <Rect x={-80} y={-66} width={14} height={24} rx={3.5} fill="none" stroke={CREAM_BG} strokeWidth={1.8} />
            <Rect x={-78} y={-70} width={10} height={3.5} rx={1.5} fill={CREAM_BG} />
            {/* Mini House Roof */}
            <Path d="M-48,-64 L-25,-76 L-2,-64" fill="none" stroke={CREAM_BG} strokeWidth={2.2} strokeLinecap="round" />
            <Rect x={-28} y={-69} width={6} height={6} fill={CREAM_BG} />
            <Line x1={-25} y1={-69} x2={-25} y2={-63} stroke={INK} strokeWidth={0.9} />
            <Line x1={-28} y1={-66} x2={-22} y2={-66} stroke={INK} strokeWidth={0.9} />
            {/* Brand Name on Truck */}
            <SvgText
              x={-25}
              y={-51}
              fill={CREAM_BG}
              fontSize={9.6}
              fontWeight="800"
              textAnchor="middle"
              letterSpacing={0.5}
            >
              MA INTI
            </SvgText>
            <SvgText
              x={-25}
              y={-39}
              fill={CREAM_BG}
              fontSize={9.6}
              fontWeight="800"
              textAnchor="middle"
              letterSpacing={0.3}
            >
              PACHALLU
            </SvgText>

            {/* Truck Cabin */}
            <Path
              d="M23,-68 L43,-68 C47,-68 50,-64 53,-53 L58,-42 C60,-38 61,-35 61,-30 L61,-18 L23,-18 Z"
              fill={INK}
            />
            <Path d="M29,-62 L42,-62 L49,-44 L29,-44 Z" fill={CREAM_BG} />
            <Rect x={-88} y={-20} width={152} height={7} rx={2.5} fill={INK} />

            {/* Rotating Truck Wheels */}
            <SpokedWheel cx={-56} cy={-14} r={14} angleDeg={frame.truckWheelDeg} />
            <SpokedWheel cx={38} cy={-14} r={14} angleDeg={frame.truckWheelDeg} />
          </G>

          {/* Animated Dashed Route Path & Chilli-Red Destination Pin */}
          <Path
            d={`M1420,${groundY - 12} Q1460,${groundY - 26} 1495,${groundY - 12} T1536,${groundY - 22}`}
            fill="none"
            stroke={INK}
            strokeWidth={2.4}
            strokeDasharray="6 6"
            strokeDashoffset={frame.routeDashOffset}
            strokeLinecap="round"
          />
          <G transform={`translate(1538, ${groundY - 28 + Math.sin(frame.elapsedMs / 240) * 3})`}>
            <Path
              d="M0,0 C-10,-12 -12,-21 -12,-26 C-12,-33 -7,-38 0,-38 C7,-38 12,-33 12,-26 C12,-21 10,-12 0,0 Z"
              fill={CHILLI_RED}
            />
            <Circle cx={0} cy={-26} r={4.5} fill={CREAM_BG} />
          </G>

          {/* Customer Village Home, Picket Fence & Swaying Coconut Palm */}
          <G transform={`translate(1596, ${groundY})`}>
            <Rect x={-46} y={-22} width={36} height={3} fill={INK} />
            <Rect x={-46} y={-11} width={36} height={3} fill={INK} />
            <Rect x={-42} y={-28} width={4} height={28} rx={1} fill={INK} />
            <Rect x={-33} y={-28} width={4} height={28} rx={1} fill={INK} />
            <Rect x={-24} y={-28} width={4} height={28} rx={1} fill={INK} />
            <Rect x={-15} y={-28} width={4} height={28} rx={1} fill={INK} />
            <SilhouetteTree x={-26} y={0} scale={0.72} />
            <Rect x={-2} y={-44} width={60} height={44} fill={INK} />
            <Polygon points="-10,-43 28,-74 66,-43" fill={INK} />
            <Rect x={46} y={-68} width={7} height={16} fill={INK} />
            <Rect x={12} y={-27} width={14} height={27} rx={2} fill={CREAM_BG} />
            <Rect x={34} y={-32} width={13} height={13} rx={1.5} fill={CREAM_BG} />
            <Line x1={40.5} y1={-32} x2={40.5} y2={-19} stroke={INK} strokeWidth={1.3} />
            <Line x1={34} y1={-25.5} x2={47} y2={-25.5} stroke={INK} strokeWidth={1.3} />
            <G transform="translate(68, 0)">
              <Path d="M-3,0 C-1,-32 4,-66 9,-92 L14,-91 C9,-65 5,-32 3,0 Z" fill={INK} />
              <G transform={`translate(11, -92) rotate(${frame.palmSwayDeg})`}>
                <Path d="M0,0 Q-22,-12 -32,4 Q-16,-3 0,0 Z" fill={INK} />
                <Path d="M0,0 Q-18,-22 -24,-8 Q-10,-12 0,0 Z" fill={INK} />
                <Path d="M0,0 Q0,-26 12,-20 Q4,-10 0,0 Z" fill={INK} />
                <Path d="M0,0 Q20,-18 32,-2 Q16,-8 0,0 Z" fill={INK} />
                <Path d="M0,0 Q22,-4 28,14 Q14,4 0,0 Z" fill={INK} />
              </G>
            </G>
          </G>

          {/* ============================================================
              SCENE 4: CUSTOMER HAPPINESS — Joyful Family Tasting Pickle (x: 1730..2090)
              ============================================================ */}
          <G transform={`translate(1862, ${groundY})`}>
            <Path d="M-128,-8 C-40,-14 40,-14 118,-6 L122,0 L-132,0 Z" fill={INK} />

            {/* FATHER (left) smiling & giving OK gesture */}
            <G transform="translate(-76, -8)">
              <Path d="M-28,0 C-26,-26 -18,-44 -2,-46 C12,-46 18,-30 22,0 Z" fill={INK} />
              <Path d="M-10,-43 L0,-31 L8,-43" fill="none" stroke={CREAM_BG} strokeWidth={1.4} />
              <G transform={`translate(-2, -52) rotate(${frame.fatherNodDeg})`}>
                <Circle cx={0} cy={-14} r={14} fill={INK} />
                <Path d="M-14,-18 C-14,-30 6,-33 13,-21 C5,-24 -4,-23 -12,-14 Z" fill={INK} />
                <Path d="M4,-17 Q7,-20 10,-17" fill="none" stroke={CREAM_BG} strokeWidth={1.6} strokeLinecap="round" />
                <Path d="M4,-11 Q9,-13 13,-10" fill="none" stroke={CREAM_BG} strokeWidth={1.8} strokeLinecap="round" />
                <Path d="M4,-7 Q9,-4 12,-8" fill="none" stroke={CREAM_BG} strokeWidth={1.5} strokeLinecap="round" />
              </G>
              <G transform={`translate(16, -24) rotate(${fatherHandDeg})`}>
                <Path d="M-4,10 L8,-14 L14,-11 L4,12 Z" fill={INK} />
                <Circle cx={13} cy={-20} r={5.5} fill={INK} />
                <Circle cx={13} cy={-20} r={2.4} fill={CREAM_BG} />
                <Line x1={12} y1={-24} x2={10} y2={-36} stroke={INK} strokeWidth={2.8} strokeLinecap="round" />
                <Line x1={16} y1={-23} x2={18} y2={-35} stroke={INK} strokeWidth={2.6} strokeLinecap="round" />
                <Line x1={18} y1={-20} x2={24} y2={-29} stroke={INK} strokeWidth={2.4} strokeLinecap="round" />
              </G>
            </G>

            {/* CHILD (center) laughing happily */}
            <G transform={`translate(-16, ${-8 + frame.childBounceY})`}>
              <Path d="M-20,0 C-17,-16 -10,-26 0,-26 C11,-26 17,-16 19,0 Z" fill={INK} />
              <Circle cx={0} cy={-38} r={12.5} fill={INK} />
              <Path d="M-12,-42 C-9,-53 8,-54 13,-42 C4,-47 -4,-45 -11,-40 Z" fill={INK} />
              <Path d="M-5,-40 Q-3,-43 -1,-40 M3,-40 Q5,-43 7,-40" fill="none" stroke={CREAM_BG} strokeWidth={1.5} strokeLinecap="round" />
              <Path d="M-4,-34 Q1,-28 6,-34 Z" fill={CREAM_BG} />
            </G>
            <Ellipse cx={12} cy={-11} rx={21} ry={4.5} fill={INK} />
            <Path d="M-4,-12 Q12,-24 27,-12 Z" fill={INK} />
            <Line x1={-10} y1={-11} x2={34} y2={-11} stroke={CREAM_BG} strokeWidth={1.1} />

            {/* MOTHER (right) tasting pickle with spoon */}
            <G transform="translate(52, -8)">
              <Path d="M-22,0 C-20,-24 -12,-42 2,-44 C15,-44 24,-24 26,0 Z" fill={INK} />
              <Path d="M-12,-38 L14,-10 M-16,-24 L10,-4" fill="none" stroke={CREAM_BG} strokeWidth={1.3} />
              <Circle cx={2} cy={-56} r={12.5} fill={INK} />
              <Circle cx={15} cy={-52} r={7} fill={INK} />
              <Circle cx={13} cy={-52} r={2.8} fill={CREAM_BG} />
              <Circle cx={16} cy={-55} r={1.8} fill={CREAM_BG} />
              <Circle cx={16} cy={-49} r={1.8} fill={CREAM_BG} />
              {/* Happy eyes & animated joyful smile facing left */}
              <Path d="M-6,-58 Q-3,-61 0,-58" fill="none" stroke={CREAM_BG} strokeWidth={1.6} strokeLinecap="round" />
              <Path
                d={`M-7,-51 Q-3,${-48.5 - frame.smileGlow * 2.5} 1,-51`}
                fill="none"
                stroke={CREAM_BG}
                strokeWidth={1.7}
                strokeLinecap="round"
              />
              <G transform={`translate(-14, -22) rotate(${motherArmDeg})`}>
                <Path d="M4,12 L-10,-12 L-4,-15 L9,9 Z" fill={INK} />
                <Line x1={-8} y1={-13} x2={-2} y2={-24} stroke={INK} strokeWidth={2.5} strokeLinecap="round" />
                <Ellipse cx={0} cy={-26} rx={4} ry={2.4} fill={INK} />
              </G>
            </G>

            {/* Pickle Jar smoothly opening on the family dining table */}
            <PickleJarSilhouette
              x={100}
              y={-8}
              scale={0.92}
              lidOpenProgress={frame.jarOpenProgress}
            />
            {/* Aroma lines wafting up once jar opens */}
            {frame.jarOpenProgress > 0.25 && (
              <G opacity={frame.jarOpenProgress * 0.75}>
                <Path
                  d={`M96,${-36 - frame.jarOpenProgress * 6} Q93,${-43 - frame.jarOpenProgress * 6} 97,${-49 - frame.jarOpenProgress * 6}`}
                  fill="none"
                  stroke={INK}
                  strokeWidth={1.4}
                  strokeLinecap="round"
                />
                <Path
                  d={`M104,${-37 - frame.jarOpenProgress * 5} Q107,${-44 - frame.jarOpenProgress * 5} 103,${-50 - frame.jarOpenProgress * 5}`}
                  fill="none"
                  stroke={INK}
                  strokeWidth={1.4}
                  strokeLinecap="round"
                />
              </G>
            )}

            {/* Joyful Emotion Speech Bubble 😍 */}
            <G
              transform={`translate(112, -88) scale(${Math.max(0.01, frame.emojiReveal)})`}
              opacity={Math.min(1, frame.emojiReveal)}
            >
              <Circle cx={0} cy={0} r={22} fill={INK} />
              <Polygon points="-12,17 -22,27 -3,20" fill={INK} />
              <Circle cx={0} cy={0} r={18.5} fill={CREAM_BG} />
              <Circle cx={0} cy={0} r={14.5} fill="#F9C94E" stroke={INK} strokeWidth={1.5} />
              <Path
                d="M-6,-1 C-9,-4 -9,-8 -6,-8 C-4.5,-8 -4,-6.5 -4,-6.5 C-4,-6.5 -3.5,-8 -2,-8 C1,-8 1,-4 -2,-1 L-4,1.5 Z"
                fill={CHILLI_RED}
              />
              <Path
                d="M4,-1 C1,-4 1,-8 4,-8 C5.5,-8 6,-6.5 6,-6.5 C6,-6.5 6.5,-8 8,-8 C11,-8 11,-4 8,-1 L6,1.5 Z"
                fill={CHILLI_RED}
              />
              <Path d="M-6,4 Q0,11 6,4 Z" fill={INK} />
            </G>

            {/* Floating ❤️ Heart */}
            <G
              transform={`translate(148, ${-52 + frame.heartFloatY}) scale(${Math.max(0.01, frame.emojiReveal)})`}
              opacity={Math.min(1, frame.emojiReveal)}
            >
              <Path
                d="M0,6 C-12,-4 -12,-14 -5,-14 C-2,-14 0,-11 0,-11 C0,-11 2,-14 5,-14 C12,-14 12,-4 0,6 Z"
                fill={CHILLI_RED}
              />
            </G>

            {/* Floating 😊 Blush Smile Badge */}
            <G
              transform={`translate(-44, ${-98 + frame.heartFloatY * 0.7}) scale(${Math.max(0.01, frame.emojiReveal * 0.9)})`}
              opacity={Math.min(1, frame.emojiReveal)}
            >
              <Circle cx={0} cy={0} r={13} fill="#F9C94E" stroke={INK} strokeWidth={1.6} />
              <Path d="M-6,-2 Q-4,-5 -2,-2 M2,-2 Q4,-5 6,-2" fill="none" stroke={INK} strokeWidth={1.6} strokeLinecap="round" />
              <Path d="M-5,3 Q0,8 5,3" fill="none" stroke={INK} strokeWidth={1.7} strokeLinecap="round" />
              <Circle cx={-7.5} cy={2} r={2} fill={CHILLI_RED} opacity={0.45} />
              <Circle cx={7.5} cy={2} r={2} fill={CHILLI_RED} opacity={0.45} />
            </G>

            {/* Porch roof corner on right */}
            <Path d="M168,-88 L230,-106 L236,-98 L174,-80 Z" fill={INK} />
            <Rect x={198} y={-88} width={6} height={88} fill={INK} />
          </G>
        </G>
      )}

      {/* 5. CONTINUOUS FOREGROUND EARTH & GRASS SILHOUETTE (1.12x subtle parallax) */}
      <Rect x={0} y={groundY - 1} width={VIEW_W} height={viewH - groundY + 2} fill={INK} />
      <G transform={`translate(${-(frame.foregroundGrassX % 180)}, 0)`}>
        {[0, 180, 360, 540].map((offset) => (
          <G key={offset} transform={`translate(${offset}, ${groundY})`}>
            <Path
              d="M0,0 L4,-14 L9,0 L14,-19 L19,0 L26,-11 L31,0 L46,0 L50,-16 L55,-4 L60,-20 L65,0 L86,0 L91,-13 L97,0 L114,0 L119,-18 L124,-3 L130,-15 L136,0 L156,0 L162,-12 L168,-2 L174,-16 L180,0 Z"
              fill={INK}
            />
          </G>
        ))}
      </G>

      {/* 6. UPPER CHAPTER STORYTELLING HEADER (0.0s – 6.5s) */}
      {frame.chapterTitleOpacity > 0.01 && (
        <G opacity={frame.chapterTitleOpacity}>
          <Path
            d={`M76,${headerTopY - 2} Q180,${headerTopY - 14} 284,${headerTopY - 3} Q290,${headerTopY + 14} 278,${headerTopY + 24} Q180,${headerTopY + 32} 82,${headerTopY + 23} Q70,${headerTopY + 12} 76,${headerTopY - 2} Z`}
            fill="url(#brushWash)"
          />
          <SvgText
            x={180}
            y={headerTopY + 18}
            fill={CHILLI_RED}
            fontSize={32}
            fontWeight="700"
            fontStyle="italic"
            textAnchor="middle"
            letterSpacing={0.4}
          >
            {frame.chapter.title}
          </SvgText>
          <SvgText
            x={180}
            y={headerTopY + 46}
            fill={INK}
            fontSize={16}
            fontWeight="600"
            fontStyle="italic"
            textAnchor="middle"
          >
            {frame.chapter.subtitle}
          </SvgText>
          <Path
            d={`M128,${headerTopY + 58} Q180,${headerTopY + 54} 232,${headerTopY + 58}`}
            fill="none"
            stroke={CHILLI_RED}
            strokeWidth={1.6}
            strokeOpacity={0.7}
            strokeLinecap="round"
          />
        </G>
      )}

      {/* 7. GRAND FINALE: BRAND REVEAL (6.5s – 8.0s) */}
      {showBrand && (
        <G opacity={frame.brandRevealProgress}>
          {/* Framing Top-Left Overhanging Mango Tree Branch with Swaying Mangoes */}
          <G transform={`translate(-4, 42) rotate(${frame.mangoBranchSwayDeg})`}>
            <Path
              d="M0,18 C42,26 84,42 134,36 C100,48 56,42 0,34 Z"
              fill={INK}
            />
            <Path d="M44,34 C60,16 86,8 106,12 C86,20 66,28 52,38 Z" fill={INK} />
            <Ellipse cx={116} cy={22} rx={14} ry={5} transform="rotate(-22 116 22)" fill={INK} />
            <Ellipse cx={136} cy={38} rx={13} ry={4.5} transform="rotate(14 136 38)" fill={INK} />
            <Ellipse cx={34} cy={18} rx={13} ry={5} transform="rotate(-35 34 18)" fill={INK} />
            <Line x1={58} y1={37} x2={58} y2={52} stroke={INK} strokeWidth={2} />
            <Path d="M58,50 C68,53 71,69 62,78 C54,84 46,75 48,63 C49,54 53,50 58,50 Z" fill={INK} />
            <Line x1={94} y1={41} x2={94} y2={58} stroke={INK} strokeWidth={2} />
            <Path d="M94,56 C105,60 108,77 98,87 C90,93 81,83 83,70 C84,60 89,56 94,56 Z" fill={INK} />
          </G>

          {/* Framing Bottom-Right Traditional Mortar, Pestle & Spice Mound */}
          <G transform={`translate(284, ${groundY - 1})`}>
            <Ellipse cx={-48} cy={-16} rx={9} ry={4} transform="rotate(-38 -48 -16)" fill={INK} />
            <Ellipse cx={-38} cy={-23} rx={8} ry={3.5} transform="rotate(-12 -38 -23)" fill={INK} />
            <Ellipse cx={-40} cy={-8} rx={9} ry={3.8} transform="rotate(18 -40 -8)" fill={INK} />
            <Path d="M-2,-46 L14,-56 C18,-58 21,-53 18,-49 L2,-28 Z" fill={INK} />
            <Path d="M-28,-32 L18,-32 C17,-14 10,-4 4,-1 L-14,-1 C-20,-4 -27,-14 -28,-32 Z" fill={INK} />
            <Ellipse cx={-5} cy={-32} rx={23} ry={4} fill={INK} />
            <Path d="M22,0 Q38,-22 56,0 Z" fill={INK} />
          </G>
        </G>
      )}
    </Svg>
  );
}
