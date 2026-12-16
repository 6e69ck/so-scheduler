import 'react';

// Apply styled-jsx's attributes to this app's React types as well. In a pnpm
// workspace Next.js can resolve its type augmentation against another copy.
declare module 'react' {
  interface StyleHTMLAttributes<T> {
    jsx?: boolean;
    global?: boolean;
  }
}
