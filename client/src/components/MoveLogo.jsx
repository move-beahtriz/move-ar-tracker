import React from 'react';

const SIZES = {
  nav: 'h-8',
  lg:  'h-14',
  sm:  'h-6',
};

export default function MoveLogo({ size = 'nav' }) {
  return (
    <img
      src="/move-logo.png"
      alt="Move"
      className={`${SIZES[size] || SIZES.nav} w-auto object-contain select-none`}
      draggable={false}
    />
  );
}
