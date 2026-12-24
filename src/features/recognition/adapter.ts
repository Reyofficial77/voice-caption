export interface RecognitionAdapter {
  readonly id: string;
  isSupported(): boolean;
  create(): SpeechRecognitionLike | null;
}
