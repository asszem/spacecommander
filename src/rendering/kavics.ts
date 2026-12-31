import { orderedSlots } from '../simulation/setup'
import type { Roster } from '../simulation/players'
import side from '../../assets/pigs/pig1.avif'
import face from '../../assets/pigs/pig2.webp'
import photo from '../../assets/pigs/pig3.jpg'
import seated from '../../assets/pigs/pig4.webp'

export const portraits = [face, side, photo, seated].map((url) => ({ url, image: new Image() }))
export type Portrait = typeof portraits[number]

export function playerSlot(roster: Roster, owner: number) {
  return orderedSlots(roster).findIndex(slot => 'id' in slot && slot.id === owner)
}

export function playerPortrait(roster: Roster, owner: number) {
  const index = playerSlot(roster, owner)
  return portraits[index % portraits.length]
}

export function drawPortrait(c: CanvasRenderingContext2D, { url, image }: Portrait, heading: number, ink: string) {
  // Fill the inside of the ring without covering its outline.
  c.save()
  c.beginPath()
  c.arc(0, 0, 0.62, 0, Math.PI * 2)
  c.clip()
  c.scale(0.79, 0.79)
  c.imageSmoothingQuality = 'high'
  if (url === side) {
    c.translate(0, 0.18)
    c.rotate(Math.PI - heading)
    if (Math.cos(heading) > 0) c.scale(1, -1)
    c.drawImage(image, -1.35, -1.4, 2.6, 2.6)
  } else if (url === photo) {
    c.drawImage(image, -1.33, -1.07, 2.66, 2.66)
  } else {
    if (url === seated) c.translate(0, 0.24)
    const size = url === face ? 2.5 : 1.94
    c.drawImage(image, -size / 2, -size / 2, size, size)
  }
  c.restore()

  // Front-facing portraits need a separate heading cue.
  c.save()
  c.rotate(-heading)
  c.beginPath()
  c.moveTo(0.98, 0)
  c.lineTo(0.76, -0.15)
  c.lineTo(0.76, 0.15)
  c.fillStyle = ink
  c.fill()
  c.restore()
}
