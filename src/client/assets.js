const Constants = require('../shared/constants');

export const assets = {};

// Every picture is drawn by code (shared/art.js) and fetched the first time it's needed. It's kept as a canvas,
// because drawing an SVG from scratch on every frame is slow
export const getAsset = (assetName) => {
  if (assets[assetName] === undefined && assetName && assetName.startsWith('gen/')) {
    assets[assetName] = null;
    const picture = new Image();
    picture.onload = () => {
      const kept = document.createElement('canvas');
      kept.width = 256;
      kept.height = 256;
      kept.getContext('2d').drawImage(picture, 0, 0, 256, 256);
      assets[assetName] = kept;
    };
    picture.onerror = () => { delete assets[assetName]; };
    picture.src = `/assets/${assetName}?v=${Constants.ART_VERSION}`; // browsers keep these for an hour
  }
  return assets[assetName];
};
