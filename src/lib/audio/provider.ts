import { AudioTrack } from "@prisma/client";

export interface LicenseDetails {
  licenseType: string;
  licenseSource: string;
  attributionRequired: boolean;
  attributionText?: string;
}

/**
 * MusicProvider interface defines the contract for connecting
 * external licensed music catalogs (e.g. Epidemic Sound, Artlist, custom)
 * to Nitin Social's Audio Library system.
 */
export interface MusicProvider {
  /**
   * Search for tracks by query, language, or category.
   */
  search(query: string, filters?: { language?: string, category?: string }): Promise<AudioTrack[]>;
  
  /**
   * Fetch a single track by its provider ID.
   */
  getTrack(id: string): Promise<AudioTrack | null>;
  
  /**
   * Get supported categories/genres from the provider.
   */
  getCategories(): Promise<string[]>;
  
  /**
   * Get supported languages from the provider.
   */
  getLanguages(): Promise<string[]>;
  
  /**
   * Generate or fetch a preview URL (usually 30-60s) for a track.
   */
  preview(trackId: string): Promise<string | null>;
  
  /**
   * Fetch specific licensing details and attribution requirements.
   */
  getLicenseInfo(trackId: string): Promise<LicenseDetails>;
}