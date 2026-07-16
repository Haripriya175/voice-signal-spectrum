/* FFT & Windowing functions */

/**
 * Perform Radix-2 Cooley-Tukey FFT in-place.
 * @param {Float32Array} re Real part array (size must be power of 2)
 * @param {Float32Array} im Imaginary part array (size must be power of 2)
 */
export function fft(re, im) {
    const N = re.length;
    if (N <= 1) return;

    // Bit reversal permutation
    let limit = 1;
    let bit = 1;
    while (limit < N) {
        limit <<= 1;
        bit++;
    }
    bit--;

    for (let i = 0; i < N; i++) {
        let rev = 0;
        let temp = i;
        for (let j = 0; j < bit; j++) {
            rev = (rev << 1) | (temp & 1);
            temp >>= 1;
        }
        if (rev > i) {
            let tempRe = re[i];
            re[i] = re[rev];
            re[rev] = tempRe;
            let tempIm = im[i];
            im[i] = im[rev];
            im[rev] = tempIm;
        }
    }

    // Cooley-Tukey decimation-in-time
    for (let len = 2; len <= N; len <<= 1) {
        const ang = (2 * Math.PI) / len;
        const wlenRe = Math.cos(ang);
        const wlenIm = -Math.sin(ang);

        for (let i = 0; i < N; i += len) {
            let wRe = 1.0;
            let wIm = 0.0;
            const halfLen = len >> 1;

            for (let j = 0; j < halfLen; j++) {
                const tr = re[i + j + halfLen] * wRe - im[i + j + halfLen] * wIm;
                const ti = re[i + j + halfLen] * wIm + im[i + j + halfLen] * wRe;

                re[i + j + halfLen] = re[i + j] - tr;
                im[i + j + halfLen] = im[i + j] - ti;
                re[i + j] += tr;
                im[i + j] += ti;

                const nextWRe = wRe * wlenRe - wIm * wlenIm;
                const nextWIm = wRe * wlenIm + wIm * wlenRe;
                wRe = nextWRe;
                wIm = nextWIm;
            }
        }
    }
}

/**
 * Perform Radix-2 Cooley-Tukey Inverse FFT in-place.
 */
export function ifft(re, im) {
    const N = re.length;
    
    // Conjuate imaginary part
    for (let i = 0; i < N; i++) {
        im[i] = -im[i];
    }
    
    // Run forward FFT
    fft(re, im);
    
    // Conjugate again and divide by N
    for (let i = 0; i < N; i++) {
        re[i] = re[i] / N;
        im[i] = -im[i] / N;
    }
}

/**
 * Generate window function coefficients.
 */
export function getWindowCoefficients(type, N) {
    const win = new Float32Array(N);
    switch (type.toLowerCase()) {
        case 'hann':
            for (let n = 0; n < N; n++) {
                win[n] = 0.5 * (1 - Math.cos((2 * Math.PI * n) / (N - 1)));
            }
            break;
        case 'hamming':
            for (let n = 0; n < N; n++) {
                win[n] = 0.54 - 0.46 * Math.cos((2 * Math.PI * n) / (N - 1));
            }
            break;
        case 'blackman':
            for (let n = 0; n < N; n++) {
                win[n] = 0.42 - 0.5 * Math.cos((2 * Math.PI * n) / (N - 1)) + 0.08 * Math.cos((4 * Math.PI * n) / (N - 1));
            }
            break;
        case 'rectangular':
        default:
            win.fill(1.0);
            break;
    }
    return win;
}

/**
 * Welch Periodogram Average Power Spectral Density
 */
export function computeWelchSpectrum(signal, fftSize = 2048, windowType = 'hann', overlap = 0.5) {
    const N = fftSize;
    const step = Math.floor(N * (1 - overlap));
    const numBins = N / 2;
    const avgSpectrum = new Float32Array(numBins).fill(0);
    
    if (signal.length < N) {
        // Zeros pad fallback
        const re = new Float32Array(N);
        const im = new Float32Array(N);
        re.set(signal);
        fft(re, im);
        for (let i = 0; i < numBins; i++) {
            avgSpectrum[i] = Math.sqrt(re[i] * re[i] + im[i] * im[i]) / N;
        }
        return avgSpectrum;
    }
    
    const win = getWindowCoefficients(windowType, N);
    let numSegments = 0;
    const re = new Float32Array(N);
    const im = new Float32Array(N);
    
    for (let offset = 0; offset + N <= signal.length; offset += step) {
        for (let n = 0; n < N; n++) {
            re[n] = signal[offset + n] * win[n];
            im[n] = 0.0;
        }
        
        fft(re, im);
        
        for (let k = 0; k < numBins; k++) {
            avgSpectrum[k] += Math.sqrt(re[k] * re[k] + im[k] * im[k]);
        }
        numSegments++;
    }
    
    if (numSegments > 0) {
        for (let k = 0; k < numBins; k++) {
            avgSpectrum[k] /= numSegments;
        }
    }
    
    return avgSpectrum;
}
