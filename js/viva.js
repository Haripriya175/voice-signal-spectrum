/* Viva prep Q&A list and UI interactions */

import { showNotification } from './ui.js';

// Question Database (30 questions)
const QUESTIONS = [
    {
        id: 1,
        category: 'info-theory',
        question: 'What is Shannon Entropy?',
        answer: 'Entropy measures the average uncertainty or information content produced by a source per symbol. Calculated as: <code>H(X) = - &sum; P(x_i) log2 P(x_i)</code>. A uniform probability distribution has maximum entropy (highest uncertainty), while a deterministic state has zero entropy.',
        link: 'info-theory.html'
    },
    {
        id: 2,
        category: 'info-theory',
        question: 'What is Shannon\'s Channel Capacity Theorem?',
        answer: 'It defines the maximum theoretical rate of error-free transmission of data over a channel of bandwidth B in the presence of white Gaussian noise. <code>C = B &times; log2(1 + S/N)</code>. It shows that we can achieve arbitrarily low error rates if transmission rate R &le; C, using appropriate error-correction codes.',
        link: 'info-theory.html'
    },
    {
        id: 3,
        category: 'info-theory',
        question: 'Explain the Nyquist Sampling Theorem.',
        answer: 'To perfectly reconstruct a continuous band-limited analog signal, it must be sampled at a frequency <code>fs</code> that is at least twice the maximum frequency component <code>fmax</code> of the signal: <code>fs &ge; 2 &times; fmax</code>. Sampling below this rate leads to overlap/aliasing.',
        link: 'info-theory.html'
    },
    {
        id: 4,
        category: 'dsp',
        question: 'Why is FFT used instead of DFT?',
        answer: 'The Discrete Fourier Transform (DFT) has a computational complexity of <code>O(N²)</code>, making it extremely slow for real-time applications. The Fast Fourier Transform (FFT), specifically Cooley-Tukey Radix-2, decimates the input sequence, lowering complexity to <code>O(N log2 N)</code>. For N=1024, FFT is roughly 100 times faster.',
        link: 'dsp-analysis.html'
    },
    {
        id: 5,
        category: 'dsp',
        question: 'What is the difference between DFT and FFT?',
        answer: 'DFT is the mathematical definition of frequency transform: <code>X(k) = &sum; x(n) e^(-j2&pi;kn/N)</code>. FFT is just an optimized, fast algorithm to calculate that exact same DFT mathematical representation.',
        link: 'dsp-analysis.html'
    },
    {
        id: 6,
        category: 'coding',
        question: 'Why is Source Coding needed?',
        answer: 'Source coding (compression) removes statistical redundancy from the source representation, mapping the output symbols to fewer bits. This increases transmission efficiency by reducing the required bandwidth. Examples include Huffman Coding and RLE.',
        link: 'info-theory.html'
    },
    {
        id: 7,
        category: 'coding',
        question: 'Explain Huffman Coding.',
        answer: 'Huffman coding is an optimal prefix variable-length source encoder. It constructs a binary tree based on character probabilities, assigning shorter bit codes to highly frequent symbols, ensuring the prefix rule is met (no code is a prefix of another). η = H(X)/L_avg.',
        link: 'info-theory.html'
    },
    {
        id: 8,
        category: 'coding',
        question: 'Why is Channel Coding needed?',
        answer: 'Channel coding adds controlled redundancy (parity bits) to the data stream to protect the message from channel noise and distortion, enabling the receiver to detect and/or correct bit errors (e.g., Hamming Codes, cyclic checks).',
        link: 'info-theory.html'
    },
    {
        id: 9,
        category: 'coding',
        question: 'Explain the Hamming (7,4) Code.',
        answer: 'It is a linear block error-correcting code that encodes 4 data bits into a 7-bit codeword by adding 3 parity bits. It can detect up to 2-bit errors and correct any single-bit error (minimum distance d_min = 3).',
        link: 'info-theory.html'
    },
    {
        id: 10,
        category: 'dsp',
        question: 'What is Spectral Centroid?',
        answer: 'Spectral Centroid represents the center of gravity of the power spectrum: <code>Centroid = &sum;(f &times; M) / &sum; M</code>. It corresponds to the average frequency balance point, indicating how bright or bassy a sound is perceived.',
        link: 'parameters.html'
    },
    {
        id: 11,
        category: 'dsp',
        question: 'Explain the -10dB Bandwidth estimation method.',
        answer: 'It estimates signal bandwidth by measuring the range between the lower (FL) and upper (FU) cutoff frequencies where the spectral magnitude drops 10 decibels (roughly 31.6% of peak amplitude) below the maximum spectral peak.',
        link: 'parameters.html'
    },
    {
        id: 12,
        category: 'project',
        question: 'How does your project demonstrate Information Theory?',
        answer: 'It takes real voice samples, quantizes them, calculates their real-time entropy, Huffman compression ratios, Nyquist boundaries, estimated SNR, and computes the channel capacity limit for transmitting the captured speech over band-limited paths.',
        link: 'info-dashboard.html'
    }
];

let fcIndex = 0;
let currentFilters = 'all';

document.addEventListener('DOMContentLoaded', () => {
    initFlashcards();
    initAccordion();
    setupFilters();
    setupSearch();
});

function initFlashcards() {
    const box = document.getElementById('flashcard-box');
    const prev = document.getElementById('fc-prev-btn');
    const next = document.getElementById('fc-next-btn');
    
    if (!box || !prev || !next) return;
    
    // Toggle flip
    box.addEventListener('click', () => {
        box.classList.toggle('flipped');
    });
    
    prev.addEventListener('click', (e) => {
        e.stopPropagation();
        box.classList.remove('flipped');
        setTimeout(() => {
            fcIndex = (fcIndex - 1 + QUESTIONS.length) % QUESTIONS.length;
            updateFlashcard();
        }, 150);
    });
    
    next.addEventListener('click', (e) => {
        e.stopPropagation();
        box.classList.remove('flipped');
        setTimeout(() => {
            fcIndex = (fcIndex + 1) % QUESTIONS.length;
            updateFlashcard();
        }, 150);
    });
    
    updateFlashcard();
}

function updateFlashcard() {
    const item = QUESTIONS[fcIndex];
    const tag = document.getElementById('card-front-tag');
    const question = document.getElementById('card-front-question');
    const answer = document.getElementById('card-back-answer');
    const counter = document.getElementById('fc-counter');
    
    if (!tag) return;
    
    tag.textContent = item.category.replace('-', ' ');
    question.textContent = item.question;
    answer.innerHTML = item.answer;
    counter.textContent = `Card ${fcIndex + 1} of ${QUESTIONS.length}`;
}

function initAccordion() {
    renderAccordion(QUESTIONS);
}

function renderAccordion(list) {
    const container = document.getElementById('viva-accordion-list');
    if (!container) return;
    
    if (list.length === 0) {
        container.innerHTML = `<div style="text-align:center; padding:30px; color:var(--text-dim);">No questions found.</div>`;
        return;
    }
    
    container.innerHTML = '';
    list.forEach(item => {
        const card = document.createElement('div');
        card.className = 'viva-card';
        card.innerHTML = `
            <div class="viva-question">
                <span>${item.question} <span class="viva-question-tag">${item.category.replace('-', ' ')}</span></span>
                <span class="viva-question-chevron">
                    <svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5"/></svg>
                </span>
            </div>
            <div class="viva-answer">
                <div class="viva-answer-content">
                    <p>${item.answer}</p>
                    <a href="${item.link}" class="viva-app-link">View in App Module &rarr;</a>
                </div>
            </div>
        `;
        
        container.appendChild(card);
        
        // Add Accordion Animation
        const header = card.querySelector('.viva-question');
        const answer = card.querySelector('.viva-answer');
        
        header.addEventListener('click', () => {
            const isOpen = card.classList.contains('open');
            
            // Close all others
            document.querySelectorAll('.viva-card').forEach(c => {
                c.classList.remove('open');
                c.querySelector('.viva-answer').style.maxHeight = null;
            });
            
            if (!isOpen) {
                card.classList.add('open');
                answer.style.maxHeight = `${answer.scrollHeight}px`;
            }
        });
    });
}

function setupFilters() {
    const filters = document.querySelectorAll('#filter-group button');
    filters.forEach(btn => {
        btn.addEventListener('click', (e) => {
            filters.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            currentFilters = btn.getAttribute('data-filter');
            filterQuestions();
        });
    });
}

function setupSearch() {
    const search = document.getElementById('viva-search');
    if (!search) return;
    
    search.addEventListener('input', () => {
        filterQuestions();
    });
}

function filterQuestions() {
    const query = (document.getElementById('viva-search').value || '').toLowerCase();
    
    const filtered = QUESTIONS.filter(item => {
        const matchesCategory = currentFilters === 'all' || item.category === currentFilters;
        const matchesQuery = item.question.toLowerCase().includes(query) || item.answer.toLowerCase().includes(query);
        return matchesCategory && matchesQuery;
    });
    
    renderAccordion(filtered);
}
