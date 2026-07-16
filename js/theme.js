/* Theme Toggle and Persistence Management */

const THEME_KEY = 'voice_spectrum_analyzer_theme';
const THEMES = ['dark', 'light', 'love'];

export function initTheme() {
    const savedTheme = localStorage.getItem(THEME_KEY);
    const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    
    // Default to system preference (dark or light) or explicitly dark, unless love is chosen
    let defaultTheme = 'dark';
    if (savedTheme && THEMES.includes(savedTheme)) {
        defaultTheme = savedTheme;
    } else if (!savedTheme && !systemPrefersDark) {
        defaultTheme = 'light';
    }
    
    setTheme(defaultTheme);
    setupThemeListeners();
}

export function setTheme(themeName) {
    if (!THEMES.includes(themeName)) return;
    
    // Apply dataset attribute to HTML element
    document.documentElement.setAttribute('data-theme', themeName);
    localStorage.setItem(THEME_KEY, themeName);
    
    // Trigger canvas redraws if data is loaded
    window.dispatchEvent(new CustomEvent('themechanged', { detail: { theme: themeName } }));
    
    updateThemeToggleUI(themeName);
}

function updateThemeToggleUI(themeName) {
    const toggleBtn = document.getElementById('theme-toggle');
    if (!toggleBtn) return;
    
    let svgContent = '';
    if (themeName === 'light') {
        // Sun icon
        svgContent = `<svg fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707m0-12.728l.707.707m12.728 12.728l.707.707M12 8a4 4 0 100 8 4 4 0 000-8z"/></svg>`;
        toggleBtn.setAttribute('title', 'Switch to Love Theme');
    } else if (themeName === 'love') {
        // Heart icon
        svgContent = `<svg fill="currentColor" viewBox="0 0 24 24"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>`;
        toggleBtn.setAttribute('title', 'Switch to Dark Theme');
    } else {
        // Moon icon
        svgContent = `<svg fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"/></svg>`;
        toggleBtn.setAttribute('title', 'Switch to Light Theme');
    }
    
    toggleBtn.innerHTML = svgContent;
}

function setupThemeListeners() {
    const toggleBtn = document.getElementById('theme-toggle');
    if (!toggleBtn) return;
    
    toggleBtn.addEventListener('click', () => {
        const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
        let nextTheme = 'dark';
        
        if (currentTheme === 'dark') {
            nextTheme = 'light';
        } else if (currentTheme === 'light') {
            nextTheme = 'love';
        } else {
            nextTheme = 'dark';
        }
        
        setTheme(nextTheme);
    });
}
