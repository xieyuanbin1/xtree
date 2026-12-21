import type { Gender } from '../types'

interface Props {
  gender?: Gender
}

/**
 * Built-in default avatars used when a person has no uploaded avatar.
 * Male/female variants use distinct silhouettes and color palettes so gender
 * is recognizable at a glance; unknown keeps the neutral placeholder.
 */
export default function DefaultAvatar({ gender = 'unknown' }: Props) {
  if (gender === 'male') {
    return (
      <svg
        viewBox="0 0 80 80"
        width="100%"
        height="100%"
        aria-hidden="true"
        focusable="false"
      >
        <circle cx="40" cy="40" r="40" fill="#dbeafe" />
        <path d="M17 73c1-14 10-24 23-24s22 10 23 24z" fill="#3b82f6" />
        <rect x="35" y="46" width="10" height="11" rx="4" fill="#e7b596" />
        <path
          d="M34 54l6 7 6-7"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.9"
        />
        <circle cx="40" cy="32" r="12.5" fill="#f3c9ad" />
        <path
          d="M27.5 32.5c0-8 5.5-13.5 12.5-13.5s12.5 5.5 12.5 13.5c-1-3-3-5-6-6-3 1.5-7.5 2-11 1.5-3 1-6 2.5-8 4.5z"
          fill="#1e3a8a"
        />
      </svg>
    )
  }

  if (gender === 'female') {
    return (
      <svg
        viewBox="0 0 80 80"
        width="100%"
        height="100%"
        aria-hidden="true"
        focusable="false"
      >
        <circle cx="40" cy="40" r="40" fill="#fce7f3" />
        <path d="M17 73c1-13 10-23 23-23s22 10 23 23z" fill="#ec4899" />
        <rect x="35" y="46" width="10" height="12" rx="4" fill="#e7b596" />
        <path
          d="M34 54c2 5 4 7 6 7s4-2 6-7"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2"
          strokeLinecap="round"
          opacity="0.9"
        />
        <path
          d="M24 29c0-9 7-16 16-16s16 7 16 16v21c0 6-2 10-5 12-3-5-4-12-4-19-2 2-5 3-7 3s-5-1-7-3c0 7-1 14-4 19-3-2-5-6-5-12z"
          fill="#9d174d"
        />
        <circle cx="40" cy="32" r="11.5" fill="#f3c9ad" />
        <path
          d="M28 32c0-7 5.5-12.5 12-12.5S52 25 52 32c-1.5-3-4-5-7-5.5-3 2-7.5 2.5-11 1.5-2 1-4.5 2.5-6 4z"
          fill="#9d174d"
        />
      </svg>
    )
  }

  return (
    <svg
      viewBox="0 0 80 80"
      width="100%"
      height="100%"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="40" cy="40" r="40" fill="#e6e9ef" />
      <circle cx="40" cy="30" r="13" fill="#b5bcc9" />
      <path d="M18 72c0-13.8 9.8-24 22-24s22 10.2 22 24z" fill="#b5bcc9" />
    </svg>
  )
}
