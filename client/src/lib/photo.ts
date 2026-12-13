/** Photos du personnel : recadrage carré et réduction dans le navigateur (photo 512 px + vignette 96 px pour les listes). */
async function carre(img: ImageBitmap, taille: number, qualite: number) {
  const c = Math.min(img.width, img.height);
  const cv = document.createElement('canvas');
  cv.width = cv.height = taille;
  cv.getContext('2d')!.drawImage(img, (img.width - c) / 2, (img.height - c) / 2, c, c, 0, 0, taille, taille);
  return cv.toDataURL('image/jpeg', qualite);
}
export async function photoDepuisFichier(f: File) {
  if (!f.type.startsWith('image/')) throw new Error('Choisissez une image (photo JPEG ou PNG)');
  const img = await createImageBitmap(f);
  return { photo: await carre(img, 512, 0.82), mini: await carre(img, 96, 0.7) };
}
