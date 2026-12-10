/**
 * OCREngine - Abstract base class for OCR engines
 */
export class OCREngine {
  constructor(config = {}) {
    this.config = config;
  }

  /**
   * Recognize text from an image or PDF page
   * @param {string} filePath - Path to the file
   * @param {Object} options - { language, preprocess }
   * @returns {{ text, confidence, pages[], metadata }}
   */
  async recognize(filePath, options = {}) {
    throw new Error('recognize() not implemented');
  }

  /**
   * Get engine capabilities
   */
  getCapabilities() {
    throw new Error('getCapabilities() not implemented');
  }

  /**
   * Estimate processing cost
   */
  estimateCost(pageCount, complexity) {
    throw new Error('estimateCost() not implemented');
  }

  /**
   * Test engine availability
   */
  async testConnection() {
    throw new Error('testConnection() not implemented');
  }
}
