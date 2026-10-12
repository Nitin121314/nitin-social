import { AudioTrack } from "@prisma/client";
import { MusicProvider, LicenseDetails } from "../provider";

const API_BASE_URL = "https://partner-content-api.epidemicsound.com";

interface EpidemicTrackResponse {
  id: string;
  title?: string;
  mainArtists?: string[];
  images?: {
    M?: string;
    default?: string;
  };
  length?: number;
  genres?: { name: string }[];
  moods?: { name: string }[];
  tierOption?: string;
  [key: string]: unknown;
}

export class EpidemicSoundProvider implements MusicProvider {
  private apiKey: string;

  constructor() {
    this.apiKey = process.env.EPIDEMIC_SOUND_API_KEY || "";
    if (!this.apiKey) {
      console.warn("EPIDEMIC_SOUND_API_KEY is not set in environment variables.");
    }
  }

  private async fetchApi(endpoint: string, options: RequestInit = {}) {
    if (!this.apiKey) {
      throw new Error("Epidemic Sound API Key is missing.");
    }

    const headers = {
      "Authorization": `Bearer ${this.apiKey}`,
      "accept": "application/json",
      ...options.headers,
    };

    const res = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    });

    if (!res.ok) {
      const errorText = await res.text();
      console.error(`[EpidemicSoundProvider] API Error (${res.status}):`, errorText);
      throw new Error(`Epidemic Sound API error: ${res.statusText}`);
    }

    return res.json();
  }

  async search(query: string, filters?: { language?: string; category?: string; limit?: number }): Promise<AudioTrack[]> {
    try {
      const limit = filters?.limit || 20;
      const params = new URLSearchParams({ limit: limit.toString() });
      if (query) {
        params.append("term", query);
      }
      
      const json = await this.fetchApi(`/v0/tracks/search?${params.toString()}`);
      
      const tracks = json.tracks || json.data || [];
      
      return tracks.map((track: EpidemicTrackResponse) => this.mapToAudioTrack(track));
    } catch (error) {
      console.error("[EpidemicSoundProvider] Search failed:", error);
      return []; 
    }
  }

  async getTrack(id: string): Promise<AudioTrack | null> {
    try {
      const json = await this.fetchApi(`/v0/tracks?ids=${id}`);
      const tracks = json.tracks || json.data || [];
      if (tracks.length > 0) {
        return this.mapToAudioTrack(tracks[0]);
      }
      return null;
    } catch (error) {
      console.error(`[EpidemicSoundProvider] getTrack failed for ${id}:`, error);
      return null;
    }
  }

  async getCategories(): Promise<string[]> {
    return ["Acoustic", "Electronic", "Pop", "Hip Hop", "Cinematic", "Ambient", "Jazz"];
  }

  async getLanguages(): Promise<string[]> {
    return ["All Languages", "English", "Instrumental"];
  }

  async preview(trackId: string): Promise<string | null> {
    try {
      const json = await this.fetchApi(`/v0/tracks/${trackId}/download?format=mp3&quality=standard`);
      return json.url || null;
    } catch (error) {
      console.error(`[EpidemicSoundProvider] preview download failed for ${trackId}:`, error);
      try {
          const streamJson = await this.fetchApi(`/v0/tracks/${trackId}/stream`);
          return streamJson.url || null;
      } catch (streamError) {
          console.error(`[EpidemicSoundProvider] stream fallback failed for ${trackId}:`, streamError);
          return null;
      }
    }
  }

  async getLicenseInfo(_trackId: string): Promise<LicenseDetails> {
    return {
      licenseType: "Epidemic Sound Partner",
      licenseSource: "epidemic_sound",
      attributionRequired: false,
    };
  }

  private mapToAudioTrack(track: EpidemicTrackResponse): AudioTrack {
    const mainArtist = track.mainArtists?.[0] || "Epidemic Sound";
    const coverUrl = track.images?.M || track.images?.default || "https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?auto=format&fit=crop&q=80&w=300";

    return {
      id: track.id,
      title: track.title || "Unknown Title",
      artist: mainArtist,
      album: null,
      coverUrl,
      audioUrl: `/api/audio/preview?provider=epidemic&id=${track.id}`,
      duration: track.length || 0,
      genre: track.genres?.[0]?.name || "General",
      category: track.moods?.[0]?.name || "Standard",
      isActive: true,
      isFeatured: track.tierOption === "FREE", 
      playCount: 0,
      licenseType: "Epidemic Sound Partner",
      licenseSource: "epidemic_sound",
      attributionRequired: false,
      attributionText: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      language: null,
      country: null,
      region: null,
      mood: null,
      releaseYear: null,
      sourceProvider: "epidemic_sound",
      providerTrackId: track.id,
      territories: [],
    } as AudioTrack;
  }
}
