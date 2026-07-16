/* Mathematical and Statistical Utilities */

/**
 * Calculates the mean of a number array.
 */
export function mean(arr) {
    if (!arr || arr.length === 0) return 0;
    let sum = 0;
    for (let i = 0; i < arr.length; i++) {
        sum += arr[i];
    }
    return sum / arr.length;
}

/**
 * Calculates variance of an array.
 */
export function variance(arr, avg = null) {
    if (!arr || arr.length <= 1) return 0;
    const m = avg !== null ? avg : mean(arr);
    let sumSq = 0;
    for (let i = 0; i < arr.length; i++) {
        const diff = arr[i] - m;
        sumSq += diff * diff;
    }
    return sumSq / (arr.length - 1);
}

/**
 * Calculates the standard deviation.
 */
export function std(arr, avg = null) {
    return Math.sqrt(variance(arr, avg));
}

/**
 * Calculates the dot product of two arrays of the same length.
 */
export function dotProduct(arr1, arr2) {
    const len = Math.min(arr1.length, arr2.length);
    let dot = 0;
    for (let i = 0; i < len; i++) {
        dot += arr1[i] * arr2[i];
    }
    return dot;
}

/**
 * Calculates the cosine similarity of two vectors.
 * Ranges from -1.0 to 1.0 (or 0.0 to 1.0 for non-negative vectors).
 */
export function cosineSimilarity(arr1, arr2) {
    const len = Math.min(arr1.length, arr2.length);
    if (len === 0) return 0.0;
    
    let dot = 0;
    let normA = 0;
    let normB = 0;
    
    for (let i = 0; i < len; i++) {
        dot += arr1[i] * arr2[i];
        normA += arr1[i] * arr1[i];
        normB += arr2[i] * arr2[i];
    }
    
    if (normA === 0 || normB === 0) return 0.0;
    return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Quantizes a float value in range [-1.0, 1.0] to a specific number of levels.
 */
export function quantize(val, levels) {
    const halfLevels = levels / 2;
    // Map [-1.0, 1.0] to integer quantization intervals
    let q = Math.round(val * halfLevels);
    if (q < -halfLevels) q = -halfLevels;
    if (q >= halfLevels) q = halfLevels - 1;
    return q / halfLevels;
}
