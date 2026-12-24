const SIZE = 400;

/** Crops the middle square of a picture and saves it as a small JPEG, which leaves out anything the camera stored, such as the place. */
export async function squarePhoto(file: File): Promise<string> {
  let picture: ImageBitmap;
  try { picture = await createImageBitmap(file); } catch { throw new Error("That file can't be used as a photo. Try a JPG or PNG."); }
  const side = Math.min(picture.width, picture.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const draw = canvas.getContext('2d')!;
  // See-through pictures would otherwise turn black.
  draw.fillStyle = '#ffffff';
  draw.fillRect(0, 0, SIZE, SIZE);
  draw.imageSmoothingQuality = 'high';
  draw.drawImage(picture, (picture.width - side) / 2, (picture.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  picture.close();
  return canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
}
