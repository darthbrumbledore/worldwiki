import type { Config } from 'tailwindcss'
import tailwindcssAnimate from 'tailwindcss-animate'
import typography from '@tailwindcss/typography'

const config: Config = {
  darkMode: ['class'],
  content: ['./src/renderer/index.html', './src/renderer/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
          container: 'hsl(var(--primary-container))',
          'on-container': 'hsl(var(--on-primary-container))'
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))'
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
          container: 'hsl(var(--error-container))',
          'on-container': 'hsl(var(--on-error-container))'
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))'
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))'
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))'
        },
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))'
        },
        /* Highland & Basalt Atelier Domain Accents */
        moss: {
          DEFAULT: 'hsl(var(--moss))',
          container: 'hsl(var(--moss-container))',
          'on-container': 'hsl(var(--on-moss-container))'
        },
        heather: {
          DEFAULT: 'hsl(var(--heather))',
          container: 'hsl(var(--heather-container))',
          'on-container': 'hsl(var(--on-heather-container))'
        },
        gorse: {
          DEFAULT: 'hsl(var(--gorse))',
          container: 'hsl(var(--gorse-container))',
          'on-container': 'hsl(var(--on-gorse-container))'
        },
        lichen: {
          DEFAULT: 'hsl(var(--lichen))',
          container: 'hsl(var(--lichen-container))',
          'on-container': 'hsl(var(--on-lichen-container))'
        },
        loch: {
          DEFAULT: 'hsl(var(--loch))',
          container: 'hsl(var(--loch-container))',
          'on-container': 'hsl(var(--on-loch-container))'
        }
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)'
      },
      fontFamily: {
        sans: ['"PT Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        serif: ['"Crimson Pro"', 'Georgia', 'Cambria', '"Times New Roman"', 'serif'],
        mono: ['"Spline Sans Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace']
      }
    }
  },
  plugins: [tailwindcssAnimate, typography]
}

export default config
