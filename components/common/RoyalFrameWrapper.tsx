import React from 'react';

export interface RoyalFrameWrapperProps {
  children: React.ReactNode;
}

export function RoyalFrameWrapper({ children }: RoyalFrameWrapperProps) {
  return <>{children}</>;
}

