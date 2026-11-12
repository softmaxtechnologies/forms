// components/Logo.js
import Image from 'next/image';

export default function Logo({ size = 34, text = true }) {
  return (
    <span 
      className="logo" 
      style={{ 
        display: 'inline-flex', 
        alignItems: 'center', 
        gap: '10px',
        margin: 0,
        padding: 0
      }}
    >
      <Image 
        src="/logo.png" 
        alt="Softmax Forms Logo" 
        width={size} 
        height={size}
        priority
        style={{
          objectFit: 'contain',
          margin: 0,
          padding: 0,
          flexShrink: 0,
          // Agar tumhari image square hai to isko gol dikhane ke liye:
          // borderRadius: '8px', 
        }} 
      />
      
      {text && (
        <span className="logo-text">
          Softmax <b>Forms</b>
        </span>
      )}
    </span>
  );
}








// export default function Logo({ size = 32, text = true }) {
//   return (
//     <span className="logo">
//       <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
//         <defs>
//           <linearGradient id="smg" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
//             <stop stopColor="#7c5cff" />
//             <stop offset="1" stopColor="#c04cf5" />
//           </linearGradient>
//         </defs>
//         <rect width="40" height="40" rx="11" fill="url(#smg)" />
//         <rect x="10" y="11" width="20" height="4" rx="2" fill="#fff" />
//         <rect x="10" y="18" width="14" height="4" rx="2" fill="#fff" opacity=".85" />
//         <path d="M11 27.5l3 3 6-6.5" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
//       </svg>
//       {text && (
//         <span className="logo-text">
//           Softmax <b>Forms</b>
//         </span>
//       )}
//     </span>
//   );
// }
