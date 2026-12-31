import assistant from '../../assets/chat/assistant.svg'
import bridge from '../../assets/chat/bridge.svg'
import tactical from '../../assets/chat/tactical.svg'

const times = new WeakMap<object, string>()

export function messageTime(message: object) {
  const saved = times.get(message)
  if (saved) return saved
  const time = new Date().toTimeString().slice(0, 5)
  times.set(message, time)
  return time
}

export function profile(title: HTMLElement, time: string, playerImage?: string) {
  const row = document.createElement('div')
  row.className = 'chat-profile'
  const portrait = document.createElement('img')
  portrait.alt = ''
  portrait.src = playerImage ?? (title.classList.contains('assistant-sender') ? assistant
    : title.textContent?.endsWith('Tactical Officer') ? tactical : bridge)
  const stamp = document.createElement('time')
  stamp.dateTime = stamp.textContent = time
  row.append(portrait, title, stamp)
  return row
}
