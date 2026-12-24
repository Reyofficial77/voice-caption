export interface RecognitionAdapter {
  readonly id: string;
  isSupported(): boolean;
  getConstructor(): SpeechRecognitionConstructorLike | null;
  create(): SpeechRecognitionLike | null;
}
