export type PublishPackAsset = {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
  sortOrder: number;
};

export type PublishPackPlatform = {
  platform: string;
  platformName: string;
  titleCandidates: string[];
  selectedTitleIndex: number;
  selectedTitle: string;
  body: string;
  tags: string[];
  intro: string;
  coverText: string;
  assets: PublishPackAsset[];
};

export type PublishPackContent = {
  version?: number;
  project: {
    id: string;
    title: string;
    status: string;
  };
  generatedAt: string;
  platforms: PublishPackPlatform[];
};
