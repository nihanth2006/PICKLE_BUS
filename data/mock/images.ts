const GITHUB_LFS_PUBLIC_BASE =
  'https://media.githubusercontent.com/media/nihanth2006/PICKLE_BUS/main/public';

function resolvePublicAssetUrl(path: string): string {
  return path.startsWith('/assets/') ? `${GITHUB_LFS_PUBLIC_BASE}${path}` : path;
}

export const IMAGES = {
  mango: 'https://images.unsplash.com/photo-1711595461788-e1c3d3c68d97?auto=format&fit=crop&w=900&q=85',
  farmer: 'https://images.unsplash.com/photo-1688492596644-b0e68aa86477?auto=format&fit=crop&w=900&q=85',
  market: 'https://images.unsplash.com/photo-1622758024330-5e65b6adbc65?auto=format&fit=crop&w=900&q=85',
  lemon: 'https://images.unsplash.com/photo-1593001874117-c99c800e3eb5?auto=format&fit=crop&w=700&q=80',
  chilli: 'https://images.unsplash.com/photo-1588252303782-cb80119abd6d?auto=format&fit=crop&w=700&q=80',
  pickle: 'https://images.unsplash.com/photo-1601702538934-efffab67ab65?auto=format&fit=crop&w=900&q=85',
  pickleJar: 'https://images.unsplash.com/photo-1610135373417-910bd43a580d?auto=format&fit=crop&w=900&q=85',
  spices: 'https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=800&q=80',
  tomato: 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=900&q=85',
  // User uploaded specific pickle images
  userAvakaya: `${GITHUB_LFS_PUBLIC_BASE}/assets/aistudio/image_5351d9eb.png`,
  userSweetMango: `${GITHUB_LFS_PUBLIC_BASE}/assets/aistudio/image_5351d9eb.png`,
  userLemon: `${GITHUB_LFS_PUBLIC_BASE}/assets/aistudio/image_5351d9eb.png`,
  userAmla: `${GITHUB_LFS_PUBLIC_BASE}/assets/aistudio/image_5351d9eb.png`,
  userGreenChilli: `${GITHUB_LFS_PUBLIC_BASE}/assets/aistudio/image_64ebf9c6.png`,
  userMixedFruit: `${GITHUB_LFS_PUBLIC_BASE}/assets/aistudio/image_64ebf9c6.png`,
  userGongura: `${GITHUB_LFS_PUBLIC_BASE}/assets/aistudio/image_64ebf9c6.png`,
  userTomato: `${GITHUB_LFS_PUBLIC_BASE}/assets/aistudio/image_64ebf9c6.png`,
  userCarrot: `${GITHUB_LFS_PUBLIC_BASE}/assets/aistudio/image_48c70f36.png`,
  userGarlic: `${GITHUB_LFS_PUBLIC_BASE}/assets/aistudio/image_48c70f36.png`,
  userGinger: `${GITHUB_LFS_PUBLIC_BASE}/assets/aistudio/image_48c70f36.png`,
  userMixedVeg: `${GITHUB_LFS_PUBLIC_BASE}/assets/aistudio/image_48c70f36.png`,
  userPanduMirchi: `${GITHUB_LFS_PUBLIC_BASE}/assets/aistudio/image_8929600d.png`,
  userGonguraChicken: `${GITHUB_LFS_PUBLIC_BASE}/assets/aistudio/image_8929600d.png`,
  userPrawn: `${GITHUB_LFS_PUBLIC_BASE}/assets/aistudio/image_8929600d.png`,
  userChicken: `${GITHUB_LFS_PUBLIC_BASE}/assets/aistudio/image_8929600d.png`,
  userMutton: `${GITHUB_LFS_PUBLIC_BASE}/assets/aistudio/image_c866d74b.png`,
  userJackfruit: `${GITHUB_LFS_PUBLIC_BASE}/assets/aistudio/image_c866d74b.png`,
};

export const AVAKAYA_STORY_IMAGES = {
  banner: { uri: `${GITHUB_LFS_PUBLIC_BASE}/assets/picklepro/andhra-avakaya-story.png` },
  process: { uri: `${GITHUB_LFS_PUBLIC_BASE}/assets/picklepro/andhra-avakaya-process.png` },
};

const PICKLE_PRO_IMAGE_PATHS = new Set<string>([
  '/assets/picklepro/amla-heritage.png',
  '/assets/picklepro/andhra-avakaya.png',
  '/assets/picklepro/beetroot.png',
  '/assets/picklepro/boneless-chicken.png',
  '/assets/picklepro/carrot.png',
  '/assets/picklepro/cauliflower.png',
  '/assets/picklepro/chicken.png',
  '/assets/picklepro/green-chilli.png',
  '/assets/picklepro/citron.png',
  '/assets/picklepro/coriander.png',
  '/assets/picklepro/cucumber.png',
  '/assets/picklepro/curd-chilli.png',
  '/assets/picklepro/curry-leaves.png',
  '/assets/picklepro/cut-mango.png',
  '/assets/picklepro/dosakaya.png',
  '/assets/picklepro/drumstick.png',
  '/assets/picklepro/fish.png',
  '/assets/picklepro/garlic.png',
  '/assets/picklepro/garlic-mango.png',
  '/assets/picklepro/ginger.png',
  '/assets/picklepro/gongura.png',
  '/assets/picklepro/gongura-chicken.png',
  '/assets/picklepro/gongura-garlic.png',
  '/assets/picklepro/gongura-mango.png',
  '/assets/picklepro/gongura-prawn.png',
  '/assets/picklepro/gooseberry.png',
  '/assets/picklepro/green-mango-thokku.png',
  '/assets/picklepro/indian-olive.png',
  '/assets/picklepro/jackfruit.png',
  '/assets/picklepro/kakarakaya.png',
  '/assets/picklepro/classic-lemon.png',
  '/assets/picklepro/lime.png',
  '/assets/picklepro/magaya.png',
  '/assets/picklepro/mango-ginger.png',
  '/assets/picklepro/mango-thokku.png',
  '/assets/picklepro/mint.png',
  '/assets/picklepro/mixed-fruit.png',
  '/assets/picklepro/mixed-vegetable.png',
  '/assets/picklepro/mutton.png',
  '/assets/picklepro/nalla-karam.png',
  '/assets/picklepro/onion.png',
  '/assets/picklepro/orange-peel.png',
  '/assets/picklepro/pandu-mirchi.png',
  '/assets/picklepro/prawn.png',
  '/assets/picklepro/pulihora-gongura.png',
  '/assets/picklepro/radish.png',
  '/assets/picklepro/red-chilli.png',
  '/assets/picklepro/ripe-mango.png',
  '/assets/picklepro/spicy-lemon.png',
  '/assets/picklepro/stuffed-chilli.png',
  '/assets/picklepro/sweet-lemon.png',
  '/assets/picklepro/sweet-mango.png',
  '/assets/picklepro/tamarind.png',
  '/assets/picklepro/andhra-tomato.png',
  '/assets/picklepro/usirikaya-niluva.png',
  '/assets/picklepro/wood-apple.png',
  '/assets/picklepro/allam-avakaya.png',
  '/assets/picklepro/vellulli.png',
  '/assets/picklepro/chintakaya.png',
  '/assets/picklepro/mirapakaya.png',
]);

export function getProductImageSource(uri: string) {
  return { uri: resolvePublicAssetUrl(uri) };
}

export function getPickleProImage(name: string): string | undefined {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/\s+pickle$/, '')
    .replace(/\s+/g, '-');
  const imagePath = `/assets/picklepro/${slug}.png`;
  return PICKLE_PRO_IMAGE_PATHS.has(imagePath) ? imagePath : undefined;
}
