import { getImage } from 'astro:assets';
import tiredBao from '../assets/branding/tired-bao.png';

export const brandPreview = tiredBao;

export function getBrandIcon() {
  return getImage({ src: tiredBao, width: 64, height: 64, fit: 'cover', format: 'png' });
}
