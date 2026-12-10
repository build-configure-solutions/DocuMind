import sharp from 'sharp';
import { getLogger } from '../config/logger.js';

const log = getLogger('imageAnalyzer');

/**
 * Analyze image quality and complexity
 * Returns quality metrics and OCR engine recommendation
 */
export async function analyzeImageQuality(filePath) {
  try {
    const image = sharp(filePath);
    const metadata = await image.metadata();
    const stats = await image.stats();

    // Calculate resolution (estimate DPI from dimensions)
    const width = metadata.width || 0;
    const height = metadata.height || 0;
    const megapixels = (width * height) / 1_000_000;

    // Estimate DPI (assuming A4 page ~8.27 x 11.69 inches)
    const estimatedDPI = Math.round(Math.max(width / 8.27, height / 11.69));

    // Analyze contrast (standard deviation of pixel values)
    const channels = stats.channels || [];
    const avgStdDev = channels.reduce((sum, ch) => sum + (ch.stdev || 0), 0) / Math.max(channels.length, 1);
    const contrast = Math.min(avgStdDev / 80, 1); // normalize to 0-1

    // Estimate noise level (low stdev in dark areas = noise)
    const noiseLevel = Math.max(0, 1 - contrast);

    // Resolution quality score
    let resolutionScore = 0;
    if (estimatedDPI >= 300) resolutionScore = 1.0;
    else if (estimatedDPI >= 200) resolutionScore = 0.7;
    else if (estimatedDPI >= 150) resolutionScore = 0.5;
    else resolutionScore = 0.3;

    // Overall quality score
    const qualityScore = (resolutionScore * 0.4 + contrast * 0.3 + (1 - noiseLevel) * 0.3);

    return {
      width,
      height,
      megapixels: Math.round(megapixels * 100) / 100,
      estimatedDPI,
      format: metadata.format,
      channels: metadata.channels,
      hasAlpha: metadata.hasAlpha || false,
      contrast: Math.round(contrast * 100) / 100,
      noiseLevel: Math.round(noiseLevel * 100) / 100,
      resolutionScore: Math.round(resolutionScore * 100) / 100,
      qualityScore: Math.round(qualityScore * 100) / 100,
    };
  } catch (err) {
    log.error({ err: err.message }, 'Error analyzing image');
    return {
      width: 0,
      height: 0,
      megapixels: 0,
      estimatedDPI: 0,
      qualityScore: 0.5,
      error: err.message,
    };
  }
}

/**
 * Preprocess image for better OCR results
 */
export async function preprocessImage(filePath, outputPath) {
  try {
    await sharp(filePath)
      .greyscale()
      .normalize() // auto contrast
      .sharpen()
      .toFile(outputPath);

    return outputPath;
  } catch (err) {
    log.error({ err: err.message }, 'Preprocessing failed');
    return filePath; // return original if preprocessing fails
  }
}
