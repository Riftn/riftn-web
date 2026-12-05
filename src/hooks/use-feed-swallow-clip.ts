ly, isActivePage, ...deps]);
}
      motion.style.translate = y === null ? '' : `0 ${(-y).toFixed(4)}px`;
      shiftPx = y === null ? 0 : Number(y.toFixed(4));
      // Keep inverse translations on physical pixels so text is not
      // resampled between pixels as the sticky edge moves.
      const dpr = window.devicePixelRatio || 1;
      if (y !== null) y = Math.round(y * dpr) / dpr;
      const value = y === null ? '' : `0 ${y.toFixed(4)}px`;
