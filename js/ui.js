/* Global User Interface components, injection, alerts, transitions */

import { initTheme } from './theme.js';
import { initSettings } from './settings.js';

export function initUI() {
    injectNavbar();
    injectFooter();
    setupMobileMenu();
    setupBackToTop();
    setupTransitions();
    
    // Initialize state
    initTheme();
    initSettings();
    
    // Inject floating particles
    injectParticles();
}

function injectNavbar() {
    const header = document.querySelector('header');
    if (header && header.classList.contains('injected')) return;
    
    // Check if we need to prepend or replace
    const navEl = document.createElement('nav');
    navEl.className = 'navbar';
    
    // Active link helper
    const activePage = window.location.pathname.split('/').pop() || 'index.html';
    const isAct = (page) => activePage === page ? 'active' : '';

    navEl.innerHTML = `
        <a href="index.html" class="nav-brand">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"></path>
                <path d="M19 10v1a7 7 0 0 1-14 0v-1"></path>
                <line x1="12" x2="12" y1="19" y2="22"></line>
            </svg>
            Spectrum Analyzer
        </a>
        <div class="nav-links" id="nav-links">
            <a href="index.html" class="nav-item ${isAct('index.html')}">Home</a>
            <a href="analyzer.html" class="nav-item ${isAct('analyzer.html')}">Live Analyzer</a>
            <a href="recorder.html" class="nav-item ${isAct('recorder.html')}">Recorder</a>
            <a href="dsp-analysis.html" class="nav-item ${isAct('dsp-analysis.html')}">DSP Analysis</a>
            <a href="history.html" class="nav-item ${isAct('history.html')}">History</a>
            <a href="info-dashboard.html" class="nav-item ${isAct('info-dashboard.html')}">IT Dashboard</a>
            <a href="info-theory.html" class="nav-item ${isAct('info-theory.html')}">IT Learning</a>
            <a href="comparison.html" class="nav-item ${isAct('comparison.html')}">Comparison</a>
            <a href="viva.html" class="nav-item ${isAct('viva.html')}">Viva Q&A</a>
            <a href="about.html" class="nav-item ${isAct('about.html')}">About</a>
        </div>
        <div class="nav-controls">
            <button class="theme-toggle-btn" id="theme-toggle" aria-label="Toggle Theme">
                <!-- Icon injected dynamically -->
            </button>
            <div class="menu-btn" id="menu-btn" aria-label="Menu">
                <div class="menu-bar"></div>
                <div class="menu-bar"></div>
                <div class="menu-bar"></div>
            </div>
        </div>
    `;
    
    document.body.prepend(navEl);
}

function injectFooter() {
    // If footer exists, inject detailed contents
    let footer = document.querySelector('footer');
    if (!footer) {
        footer = document.createElement('footer');
        document.body.appendChild(footer);
    }
    
    footer.className = 'site-footer';
    
    footer.innerHTML = `
        <div class="footer-content">
            <div class="footer-info">
                <h3>Voice Spectrum & Bandwidth Analyzer</h3>
                <p>An AI-Enhanced Voice Communication Analysis System implementing Fast Fourier Transform (FFT) and digital signal features to evaluate real-time signals.</p>
                <div class="tech-badges">
                    <span class="tech-badge">HTML5</span>
                    <span class="tech-badge">CSS3</span>
                    <span class="tech-badge">JavaScript (ES6)</span>
                    <span class="tech-badge">Web Audio API</span>
                    <span class="tech-badge">Canvas API</span>
                    <span class="tech-badge">Web Workers</span>
                </div>
            </div>
            <div class="footer-col">
                <h4>Navigation</h4>
                <div class="footer-links">
                    <a href="index.html" class="footer-link">Home</a>
                    <a href="analyzer.html" class="footer-link">Live Analyzer</a>
                    <a href="history.html" class="footer-link">History</a>
                    <a href="info-dashboard.html" class="footer-link">IT Dashboard</a>
                    <a href="info-theory.html" class="footer-link">IT Learning</a>
                </div>
            </div>
            <div class="footer-col">
                <h4>Information Theory</h4>
                <div class="footer-links">
                    <a href="viva.html" class="footer-link">Viva Q&A</a>
                    <a href="comparison.html" class="footer-link">Comparison Dashboard</a>
                    <a href="about.html" class="footer-link">About Project</a>
                </div>
            </div>
        </div>
        <div class="footer-credits">
            <span class="credits-text">Developed for B.Tech Information Theory & Coding Project by <strong>Haripriya Hariprasad</strong></span>
            <div class="social-links">
                <a href="https://www.linkedin.com/in/haripriya-lakku-67b0272b8/" target="_blank" class="social-btn" aria-label="LinkedIn">
                    <svg fill="currentColor" viewBox="0 0 24 24" width="18" height="18"><path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.32 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.79M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z"/></svg>
                </a>
                <a href="https://github.com/Haripriya175" target="_blank" class="social-btn" aria-label="GitHub">
                    <svg fill="currentColor" viewBox="0 0 24 24" width="18" height="18"><path d="M12 2A10 10 0 0 0 2 12c0 4.42 2.87 8.17 6.84 9.5.5.08.66-.23.66-.5v-1.69c-2.77.6-3.36-1.34-3.36-1.34-.46-1.16-1.11-1.47-1.11-1.47-.9-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.52 2.34 1.07 2.91.83.1-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.92 0-1.11.38-2 1.03-2.71-.1-.25-.45-1.29.1-2.64 0 0 .84-.27 2.75 1.02.79-.22 1.65-.33 2.5-.33.85 0 1.71.11 2.5.33 1.91-1.29 2.75-1.02 2.75-1.02.55 1.35.2 2.39.1 2.64.65.71 1.03 1.6 1.03 2.71 0 3.82-2.34 4.66-4.57 4.91.36.31.69.92.69 1.85V21c0 .27.16.59.67.5C19.14 20.16 22 16.42 22 12A10 10 0 0 0 12 2z"/></svg>
                </a>
            </div>
        </div>
    `;
}

function setupMobileMenu() {
    const menuBtn = document.getElementById('menu-btn');
    const navLinks = document.getElementById('nav-links');
    if (!menuBtn || !navLinks) return;
    
    menuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        navLinks.classList.toggle('open');
        menuBtn.classList.toggle('active');
    });
    
    document.addEventListener('click', (e) => {
        if (!navLinks.contains(e.target) && !menuBtn.contains(e.target)) {
            navLinks.classList.remove('open');
            menuBtn.classList.remove('active');
        }
    });
}

function setupBackToTop() {
    const btn = document.createElement('button');
    btn.className = 'back-to-top';
    btn.innerHTML = `<svg fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24" width="20" height="20"><path stroke-linecap="round" stroke-linejoin="round" d="M4.5 15.75l7.5-7.5 7.5 7.5"/></svg>`;
    btn.setAttribute('aria-label', 'Back to top');
    document.body.appendChild(btn);
    
    window.addEventListener('scroll', () => {
        if (window.scrollY > 300) {
            btn.classList.add('visible');
        } else {
            btn.classList.remove('visible');
        }
    });
    
    btn.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    });
}

function setupTransitions() {
    const containers = document.querySelectorAll('.container');
    containers.forEach(container => {
        container.classList.add('page-slide-enter');
    });
}

export function showLoading(text = 'Loading Analysis System...') {
    let loader = document.getElementById('global-loader');
    if (!loader) {
        loader = document.createElement('div');
        loader.id = 'global-loader';
        loader.style = `
            position: fixed; top: 0; left: 0; width: 100vw; height: 100vh;
            background: rgba(var(--bg-dark), 0.9); z-index: 1000;
            display: flex; flex-direction: column; align-items: center; justify-content: center;
            backdrop-filter: blur(10px); transition: opacity 0.3s ease;
        `;
        loader.innerHTML = `
            <div style="width: 60px; height: 60px; border: 4px solid var(--border-color); border-top-color: var(--primary); border-radius: 50%; animation: rotateLoader 1s infinite linear; margin-bottom: 20px;"></div>
            <div id="loader-text" style="font-family: var(--font-heading); color: var(--white); font-size: 1.1rem; font-weight: 500;"></div>
        `;
        document.body.appendChild(loader);
    }
    
    document.getElementById('loader-text').textContent = text;
    loader.style.opacity = '1';
    loader.style.pointerEvents = 'all';
}

export function hideLoading() {
    const loader = document.getElementById('global-loader');
    if (loader) {
        loader.style.opacity = '0';
        loader.style.pointerEvents = 'none';
    }
}

export function showNotification(message, type = 'info') {
    const container = document.getElementById('notif-container') || (() => {
        const c = document.createElement('div');
        c.id = 'notif-container';
        c.style = 'position: fixed; bottom: 24px; left: 24px; display: flex; flex-direction: column; gap: 10px; z-index: 999; pointer-events: none;';
        document.body.appendChild(c);
        return c;
    })();
    
    const toast = document.createElement('div');
    toast.style = `
        padding: 12px 24px; border-radius: 12px; font-weight: 500; font-size: 0.9rem;
        box-shadow: var(--shadow-premium); background: var(--bg-card); backdrop-filter: blur(10px);
        border: 1px solid var(--border-color); color: var(--text-main); transform: translateY(20px);
        opacity: 0; transition: all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275); pointer-events: all;
    `;
    
    if (type === 'success') toast.style.borderColor = 'var(--success)';
    if (type === 'error') toast.style.borderColor = 'var(--error)';
    
    toast.textContent = message;
    container.appendChild(toast);
    
    // Trigger transition
    setTimeout(() => {
        toast.style.transform = 'translateY(0)';
        toast.style.opacity = '1';
    }, 50);
    
    // Remove after 3s
    setTimeout(() => {
        toast.style.transform = 'translateY(-20px)';
        toast.style.opacity = '0';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

function injectParticles() {
    const cont = document.createElement('div');
    cont.className = 'particles-container';
    
    for (let i = 0; i < 15; i++) {
        const p = document.createElement('div');
        p.className = 'particle';
        
        const size = Math.random() * 80 + 20;
        const left = Math.random() * 100;
        const delay = Math.random() * 10;
        const duration = Math.random() * 10 + 10;
        
        p.style.width = `${size}px`;
        p.style.height = `${size}px`;
        p.style.left = `${left}%`;
        p.style.animationDelay = `${delay}s`;
        p.style.animationDuration = `${duration}s`;
        
        cont.appendChild(p);
    }
    
    document.body.appendChild(cont);
}
