/** Дизайн-система майстерні «Грань». Кольори тем задано змінними в src/input.css. */
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

module.exports = {
  content: ['./src/layout.html', './src/pages/*.html', './src/js/*.js', './scripts/build.js'], // у build.js — розмітка меню
  theme: {
    extend: {
      colors: {
        velvet: token('velvet'),   // тло
        tray: token('tray'),       // відділення лотка, панелі
        deep: token('deep'),       // заглиблення
        ink: token('ink'),         // текст
        accent: token('accent'),
        onaccent: token('on-accent'),  // текст на акценті
        error: token('error')
      },
      fontFamily: {
        sans: ['"Golos Text"', '"Golos Fallback"', 'system-ui', 'sans-serif'],
        display: ['Forum', '"Forum Fallback"', 'Georgia', 'serif']
      }
    }
  },
  plugins: []
};
