import React from 'react';
import { ASSET_PATHS, getSpriteBackgroundPosition } from '../utils/menuConfig';

interface MenuSpriteIconProps {
  col: 0 | 1 | 2;
  row: 0 | 1;
  label: string;
  sizeClassName?: string;
}

export const MenuSpriteIcon: React.FC<MenuSpriteIconProps> = ({
  col,
  row,
  label,
  sizeClassName = 'w-20 h-20 sm:w-24 sm:h-24',
}) => {
  const position = getSpriteBackgroundPosition(col, row);

  return (
    <div
      role="img"
      aria-label={`Ikon ${label}`}
      className={`${sizeClassName} shrink-0 bg-no-repeat transition-transform duration-200 group-hover:scale-105 drop-shadow-[0_6px_14px_rgba(0,0,0,0.65)]`}
      style={{
        backgroundImage: `url("${ASSET_PATHS.iconsSprite}")`,
        backgroundSize: '300% 200%',
        backgroundPosition: position,
      }}
    />
  );
};
