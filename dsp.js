/**
 * DSP Helper Functions for Voice Spectrum & Bandwidth Analyzer
 * Contains:
 * - FFT (Cooley-Tukey Radix-2)
 * - Welch's Periodogram method (Averaged short-time FFT with Hann window)
 * - Feature extraction (RMS, Max, Min, ZCR, SNR, Peak Frequency, Centroid, Bandwidth)
 */

/**
 * Perform Radix-2 Cooley-Tukey FFT in-place.
 * @param {Float32Array} re Real part array (size must be power of 2)
 * @param {Float32Array} im Imaginary part array (size must be power of 2)
 */
function fft(re, im) {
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
        const wlenIm = -Math.sin(ang); // negative for forward FFT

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
 * Computes the average magnitude spectrum using Welch's method.
 * @param {Float32Array} signal Raw PCM audio signal
 * @param {number} fftSize Size of FFT window (power of 2)
 * @param {number} overlapFraction Fraction of overlap between windows (e.g. 0.5)
 * @returns {Float32Array} The average magnitude spectrum (size fftSize / 2)
 */
export function computeWelchSpectrum(signal, fftSize = 2048, overlapFraction = 0.5) {
    const N = fftSize;
    const step = Math.floor(N * (1 - overlapFraction));
    const numBins = N / 2;
    const avgSpectrum = new Float32Array(numBins).fill(0);
    
    if (signal.length < N) {
        // Fallback for very short signals: pad with zeros and run single FFT
        const re = new Float32Array(N);
        const im = new Float32Array(N);
        re.set(signal);
        fft(re, im);
        for (let i = 0; i < numBins; i++) {
            avgSpectrum[i] = Math.sqrt(re[i] * re[i] + im[i] * im[i]) / N;
        }
        return avgSpectrum;
    }

    // Hann window
    const win = new Float32Array(N);
    let winSumSq = 0;
    for (let n = 0; n < N; n++) {
        win[n] = 0.5 * (1 - Math.cos((2 * Math.PI * n) / (N - 1)));
        winSumSq += win[n] * win[n];
    }

    let numSegments = 0;
    const re = new Float32Array(N);
    const im = new Float32Array(N);

    for (let offset = 0; offset + N <= signal.length; offset += step) {
        // Prepare windowed frame
        for (let n = 0; n < N; n++) {
            re[n] = signal[offset + n] * win[n];
            im[n] = 0;
        }

        fft(re, im);

        // Accumulate magnitude (normalized)
        for (let k = 0; k < numBins; k++) {
            const mag = Math.sqrt(re[k] * re[k] + im[k] * im[k]);
            avgSpectrum[k] += mag;
        }
        numSegments++;
    }

    // Average the spectrum
    if (numSegments > 0) {
        for (let k = 0; k < numBins; k++) {
            avgSpectrum[k] /= numSegments;
        }
    }

    return avgSpectrum;
}

/**
 * Calculate statistical features of an audio channel.
 * @param {Float32Array} signal Raw PCM data
 * @param {number} sampleRate Sampling frequency in Hz
 * @returns {object} Extracted stats (RMS, Max, Min, ZCR, SNR, Energy)
 */
export function extractTimeDomainStats(signal, sampleRate) {
    const N = signal.length;
    if (N === 0) {
        return { rms: 0, maxVal: 0, minVal: 0, zcr: 0, energy: 0, snr: 0 };
    }

    let sumSq = 0;
    let maxVal = -Infinity;
    let minVal = Infinity;
    let zeroCrossings = 0;

    for (let i = 0; i < N; i++) {
        const val = signal[i];
        sumSq += val * val;
        if (val > maxVal) maxVal = val;
        if (val < minVal) minVal = val;

        if (i > 0) {
            // Sign change check
            if ((signal[i] >= 0 && signal[i - 1] < 0) || (signal[i] < 0 && signal[i - 1] >= 0)) {
                zeroCrossings++;
            }
        }
    }

    const rms = Math.sqrt(sumSq / N);
    const energy = sumSq;
    const zcr = zeroCrossings / (N / sampleRate); // crossings per second

    // Calculate SNR based on segmental energy comparison
    const snr = estimateSegmentalSNR(signal, sampleRate);

    return {
        rms,
        maxVal,
        minVal,
        zcr, // in Hz (crossings per second)
        zcrNormalized: zeroCrossings / (N - 1), // normalized crossings per sample
        energy,
        snr
    };
}

/**
 * Estimate Signal-to-Noise Ratio (SNR) for speech based on a two-state energy distribution.
 * Assumes the signal contains both speech intervals and background noise intervals.
 */
function estimateSegmentalSNR(signal, sampleRate) {
    const frameSize = Math.floor(sampleRate * 0.02); // 20ms frames
    if (signal.length < frameSize * 5) return 25.0; // default/fallback for very short audio

    const frameRMS = [];
    for (let offset = 0; offset + frameSize <= signal.length; offset += frameSize) {
        let frameSumSq = 0;
        for (let i = 0; i < frameSize; i++) {
            const v = signal[offset + i];
            frameSumSq += v * v;
        }
        frameRMS.push(Math.sqrt(frameSumSq / frameSize));
    }

    // Sort powers
    frameRMS.sort((a, b) => a - b);
    const numFrames = frameRMS.length;

    // Background noise: lowest 15% of frames
    const noisePct = 0.15;
    const numNoiseFrames = Math.max(1, Math.floor(numFrames * noisePct));
    let noisePowerSum = 0;
    for (let i = 0; i < numNoiseFrames; i++) {
        noisePowerSum += frameRMS[i] * frameRMS[i];
    }
    const noisePower = noisePowerSum / numNoiseFrames;

    // Active speech: highest 35% of frames (speech is active/spiky)
    const speechPct = 0.35;
    const numSpeechFrames = Math.max(1, Math.floor(numFrames * speechPct));
    let speechPowerSum = 0;
    const startIndex = numFrames - numSpeechFrames;
    for (let i = startIndex; i < numFrames; i++) {
        speechPowerSum += frameRMS[i] * frameRMS[i];
    }
    const speechPower = speechPowerSum / numSpeechFrames;

    // Safe SNR calculation
    const floor = 1e-10;
    if (noisePower < floor) {
        return speechPower > floor ? 60.0 : 0.0; // highly clean or dead silent
    }
    
    const snrLinear = speechPower / noisePower;
    const snrDb = 10 * Math.log10(Math.max(1.0, snrLinear));
    
    // Voice SNR normally falls between 5dB and 55dB
    return Math.min(60, Math.max(0, snrDb));
}

/**
 * Extract Spectral Features from Welch average spectrum
 * @param {Float32Array} spectrum Average magnitude spectrum
 * @param {number} sampleRate Sampling frequency in Hz
 * @returns {object} Spectral stats (Peak Frequency, Spectral Centroid, Bandwidth parameters)
 */
export function extractSpectralStats(spectrum, sampleRate) {
    const numBins = spectrum.length;
    const fftSize = numBins * 2;
    const df = sampleRate / fftSize;

    // 1. Peak Frequency
    // We ignore bins below ~50Hz (hum) and look for the absolute maximum index
    const minBin = Math.max(1, Math.floor(50 / df));
    let maxMag = -1;
    let peakIndex = minBin;
    
    for (let k = minBin; k < numBins; k++) {
        if (spectrum[k] > maxMag) {
            maxMag = spectrum[k];
            peakIndex = k;
        }
    }
    const peakFreq = peakIndex * df;

    // 2. Spectral Centroid
    let sumMagFreq = 0;
    let sumMag = 0;
    for (let k = 0; k < numBins; k++) {
        const freq = k * df;
        const mag = spectrum[k];
        sumMagFreq += freq * mag;
        sumMag += mag;
    }
    const centroid = sumMag > 0 ? (sumMagFreq / sumMag) : 0;

    // 3. Bandwidth (using -10dB method relative to peak magnitude for voice analysis)
    // -10dB is standard for voice spectrogram analysis because voice falls off rapidly
    const threshDb = -10;
    const threshLinear = maxMag * Math.pow(10, threshDb / 20);

    // Find Lower Cutoff (fx_lower)
    let lowerIndex = minBin;
    for (let k = minBin; k < numBins; k++) {
        if (spectrum[k] >= threshLinear) {
            lowerIndex = k;
            break;
        }
    }
    const lowerCutoff = lowerIndex * df;

    // Find Upper Cutoff (fx_upper)
    // We search backwards from Nyquist or a reasonable limit (e.g. 10kHz to avoid parsing pure silence)
    const upperLimitBin = Math.min(numBins - 1, Math.floor(12000 / df));
    let upperIndex = upperLimitBin;
    for (let k = upperLimitBin; k >= lowerIndex; k--) {
        if (spectrum[k] >= threshLinear) {
            upperIndex = k;
            break;
        }
    }
    // Safeguard upper index to not overlap exactly with lower window unless signal is empty
    if (upperIndex <= lowerIndex) {
        upperIndex = Math.min(numBins - 1, lowerIndex + Math.floor(2000 / df));
    }
    const upperCutoff = upperIndex * df;
    const bandwidth = Math.max(0, upperCutoff - lowerCutoff);

    return {
        peakFreq,
        centroid,
        lowerCutoff,
        upperCutoff,
        bandwidth,
        maxMag,
        threshLinear
    };
}
