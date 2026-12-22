const Constants = require('../shared/constants');

// the rest are drawn by code, in shared/art.js
const ASSET_NAMES = [
  'slime.png',
  'goober.png',
  'goblin_king.png',
  'goblin.png',
  'wolf.png',
  'rock_snail.png',
];

export const assets = {};

const downloadPromise = Promise.all(ASSET_NAMES.map(downloadAsset));

function downloadAsset(assetName) {
  return new Promise(resolve => {
    const asset = new Image();
    asset.onload = () => {
      assets[assetName] = asset;
      resolve();
    };
    asset.src = `/assets/${assetName}`;
  });
}

export const downloadAssets = () => downloadPromise;

// Pictures drawn by code aren't in the list: each is fetched the first time it's needed. It's kept as a canvas,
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
