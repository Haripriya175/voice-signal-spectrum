/* DSP Analysis pipeline, metrics, calculations, noise filter and VAD */

import { computeWelchSpectrum } from './fft.js';

// Noise Reduction: Simple Spectral Subtraction
export function applyNoiseReduction(signal, sampleRate) {
    const N = 512;
    const output = new Float32Array(signal.length);
    output.set(signal);
    
    // Assume first 200ms is noise floor
    const noiseDuration = Math.min(signal.length, Math.floor(sampleRate * 0.2));
    if (noiseDuration < N) return output;
    
    // Estimate noise average amplitude profile
    let noiseRMS = 0;
    for (let i = 0; i < noiseDuration; i++) {
        noiseRMS += signal[i] * signal[i];
    }
    noiseRMS = Math.sqrt(noiseRMS / noiseDuration);
    
    // Simple noise floor gate threshold subtraction
    const thresh = noiseRMS * 1.5;
    for (let i = 0; i < output.length; i++) {
        if (Math.abs(output[i]) < thresh) {
            output[i] = 0.0;
        } else {
            // Smooth soft-knee gate
            const sign = Math.sign(output[i]);
            output[i] = sign * (Math.abs(output[i]) - thresh * 0.5);
        }
    }
    
    return output;
}

// Voice Activity Detection (VAD): Energy and ZCR based
export function detectVoiceActivity(signal, sampleRate) {
    const frameSize = Math.floor(sampleRate * 0.02); // 20ms frame
    const activeFrames = [];
    
    // Thresholds
    const energyThresh = 0.001;
    const zcrThresh = 400; // ZCR cross threshold for unvoiced/noise
    
    for (let offset = 0; offset + frameSize <= signal.length; offset += frameSize) {
        let frameEnergy = 0;
        let frameZCR = 0;
        
        for (let i = 0; i < frameSize; i++) {
            const v = signal[offset + i];
            frameEnergy += v * v;
            if (i > 0) {
                if ((signal[offset + i] >= 0 && signal[offset + i - 1] < 0) ||
                    (signal[offset + i] < 0 && signal[offset + i - 1] >= 0)) {
                    frameZCR++;
                }
            }
        }
        frameEnergy = frameEnergy / frameSize;
        frameZCR = frameZCR / (frameSize / sampleRate);
        
        // Active frame condition
        const active = frameEnergy > energyThresh && frameZCR < zcrThresh;
        activeFrames.push(active);
    }
    
    return activeFrames;
}

// Normalization: Scale to peak limit
export function normalizeSignal(signal) {
    const output = new Float32Array(signal.length);
    let max = 0;
    for (let i = 0; i < signal.length; i++) {
        const val = Math.abs(signal[i]);
        if (val > max) max = val;
    }
    
    if (max > 0) {
        for (let i = 0; i < signal.length; i++) {
            output[i] = signal[i] / max;
        }
    } else {
        output.set(signal);
    }
    return output;
}

// Autocorrelation Pitch Detector
export function detectPitch(signal, sampleRate) {
    // F0 range for voice: 50Hz to 500Hz
    const minPeriod = Math.floor(sampleRate / 500);
    const maxPeriod = Math.floor(sampleRate / 50);
    
    // Frame size for pitch tracking: 40ms
    const N = Math.min(signal.length, Math.floor(sampleRate * 0.04));
    if (N < maxPeriod) return 0;
    
    let bestR = -Infinity;
    let bestPeriod = -1;
    
    for (let period = minPeriod; period <= maxPeriod; period++) {
        let r = 0;
        for (let i = 0; i < N - period; i++) {
            r += signal[i] * signal[i + period];
        }
        if (r > bestR) {
            bestR = r;
            bestPeriod = period;
        }
    }
    
    if (bestPeriod > 0) {
        const f0 = sampleRate / bestPeriod;
        return (f0 >= 50 && f0 <= 500) ? f0 : 0;
    }
    return 0;
}

// Extract Time Domain stats
export function extractTimeDomainStats(signal, sampleRate) {
    const N = signal.length;
    if (N === 0) return { rms: 0, maxVal: 0, minVal: 0, zcr: 0, energy: 0, snr: 0, crestFactor: 1, dynamicRange: 0 };
    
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
            if ((signal[i] >= 0 && signal[i - 1] < 0) || (signal[i] < 0 && signal[i - 1] >= 0)) {
                zeroCrossings++;
            }
        }
    }
    
    const rms = Math.sqrt(sumSq / N);
    const energy = sumSq;
    const zcr = zeroCrossings / (N / sampleRate);
    
    // Crest Factor: Ratio of peak to RMS
    const crestFactor = rms > 0 ? Math.max(Math.abs(maxVal), Math.abs(minVal)) / rms : 1;
    
    // Dynamic Range: Peak-to-average ratio in dB
    const dynamicRange = rms > 0 ? 20 * Math.log10(Math.max(Math.abs(maxVal), Math.abs(minVal)) / rms) : 0;
    
    // Estimate SNR
    const snr = estimateSegmentalSNR(signal, sampleRate);
    
    return { rms, maxVal, minVal, zcr, energy, snr, crestFactor, dynamicRange };
}

function estimateSegmentalSNR(signal, sampleRate) {
    const frameSize = Math.floor(sampleRate * 0.02);
    if (signal.length < frameSize * 5) return 25.0;
    
    const frameRMS = [];
    for (let offset = 0; offset + frameSize <= signal.length; offset += frameSize) {
        let sum = 0;
        for (let i = 0; i < frameSize; i++) {
            sum += signal[offset + i] * signal[offset + i];
        }
        frameRMS.push(Math.sqrt(sum / frameSize));
    }
    
    frameRMS.sort((a, b) => a - b);
    const len = frameRMS.length;
    
    // Background noise: lowest 15% frames
    const noisePct = 0.15;
    const numNoise = Math.max(1, Math.floor(len * noisePct));
    let noisePow = 0;
    for (let i = 0; i < numNoise; i++) {
        noisePow += frameRMS[i] * frameRMS[i];
    }
    noisePow /= numNoise;
    
    // Active speech: highest 35% frames
    const speechPct = 0.35;
    const numSpeech = Math.max(1, Math.floor(len * speechPct));
    let speechPow = 0;
    const startIndex = len - numSpeech;
    for (let i = startIndex; i < len; i++) {
        speechPow += frameRMS[i] * frameRMS[i];
    }
    speechPow /= numSpeech;
    
    if (noisePow < 1e-10) {
        return speechPow > 1e-10 ? 60.0 : 0.0;
    }
    
    const snrDb = 10 * Math.log10(speechPow / noisePow);
    return Math.min(60, Math.max(0, snrDb));
}

// Extract Spectral metrics
export function extractSpectralStats(spectrum, sampleRate) {
    const numBins = spectrum.length;
    const fftSize = numBins * 2;
    const df = sampleRate / fftSize;
    
    // Find Peak Frequency (ignore hum below 40Hz)
    const minBin = Math.max(1, Math.floor(40 / df));
    let maxMag = -1;
    let peakIndex = minBin;
    
    for (let k = minBin; k < numBins; k++) {
        if (spectrum[k] > maxMag) {
            maxMag = spectrum[k];
            peakIndex = k;
        }
    }
    const peakFreq = peakIndex * df;
    
    // Spectral Centroid
    let sumMagFreq = 0;
    let sumMag = 0;
    for (let k = 0; k < numBins; k++) {
        const freq = k * df;
        const mag = spectrum[k];
        sumMagFreq += freq * mag;
        sumMag += mag;
    }
    const centroid = sumMag > 0 ? (sumMagFreq / sumMag) : 0;
    
    // Bandwidth cutoffs (-10dB method)
    const threshDb = -10;
    const threshLinear = maxMag * Math.pow(10, threshDb / 20);
    
    let lowerIndex = minBin;
    for (let k = minBin; k < numBins; k++) {
        if (spectrum[k] >= threshLinear) {
            lowerIndex = k;
            break;
        }
    }
    const lowerCutoff = lowerIndex * df;
    
    const upperLimitBin = Math.min(numBins - 1, Math.floor(12000 / df));
    let upperIndex = upperLimitBin;
    for (let k = upperLimitBin; k >= lowerIndex; k--) {
        if (spectrum[k] >= threshLinear) {
            upperIndex = k;
            break;
        }
    }
    const upperCutoff = upperIndex * df;
    const bandwidth = Math.max(0, upperCutoff - lowerCutoff);
    
    // Spectral Flatness
    let sumLn = 0;
    let sumArith = 0;
    for (let k = 0; k < numBins; k++) {
        const val = spectrum[k] + 1e-10;
        sumLn += Math.log(val);
        sumArith += val;
    }
    const geomMean = Math.exp(sumLn / numBins);
    const arithMean = sumArith / numBins;
    const flatness = arithMean > 0 ? geomMean / arithMean : 0;
    
    return {
        peakFreq,
        centroid,
        lowerCutoff,
        upperCutoff,
        bandwidth,
        flatness,
        maxMag,
        threshLinear
    };
}

// Assess Voice Quality & Score
export function assessVoiceQuality(timeStats, spectralStats) {
    const rms = timeStats.rms;
    const snr = timeStats.snr;
    const bandwidth = spectralStats.bandwidth;
    
    // Quality weights
    // SNR: 40%, Dynamic Range: 25%, Bandwidth: 20%, Flatness: 15%
    let score = 0;
    
    // SNR Contribution (0 to 60 dB mapped to 0 to 100)
    const snrScore = Math.min(100, (snr / 45) * 100);
    score += snrScore * 0.40;
    
    // Dynamic Range contribution (0 to 30 dB mapped to 0 to 100)
    const dynScore = Math.min(100, (timeStats.dynamicRange / 25) * 100);
    score += dynScore * 0.25;
    
    // Voice Bandwidth contribution (standard speech is 300Hz to 3400Hz = 3100Hz bandwidth)
    // We score closer to 3000Hz highest for clean speech
    const bwDiff = Math.abs(bandwidth - 3100);
    const bwScore = Math.max(0, 100 - (bwDiff / 1500) * 100);
    score += bwScore * 0.20;
    
    // Flatness (Lower flatness means more periodic/voiced, better quality score)
    const flatScore = (1 - spectralStats.flatness) * 100;
    score += flatScore * 0.15;
    
    score = Math.round(Math.max(0, Math.min(100, score)));
    
    let grade = 'Fair';
    let suggestions = [];
    
    if (score >= 80) {
        grade = 'Excellent';
        suggestions = [
            'Highly clean signal with premium signal-to-noise ratio.',
            'Periodic voicing features represent clear vocal health.',
            'Dynamic range suggests minimal background compression.'
        ];
    } else if (score >= 60) {
        grade = 'Good';
        suggestions = [
            'Clean signal, suitable for communication platforms.',
            'Minor ambient noise observed in quiet segments.',
            'Try speaking directly into the microphone for clearer peaks.'
        ];
    } else if (score >= 40) {
        grade = 'Fair';
        suggestions = [
            'Noticeable background noise levels or weak input gains.',
            'Ensure you are in a quiet room and increase microphone levels.',
            'Some signal clipping or dynamic flatness observed.'
        ];
    } else {
        grade = 'Poor';
        suggestions = [
            'Highly noisy signal, speech details obscured.',
            'Change audio capture devices or eliminate heavy hum/drones.',
            'Bit errors or quantization losses might be present.'
        ];
    }
    
    return { score, grade, suggestions };
}
