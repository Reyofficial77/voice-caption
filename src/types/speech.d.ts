export {};

declare global {
  type SpeechRecognitionAvailability = 'available' | 'downloadable' | 'downloading' | 'unavailable';
  type SpeechRecognitionOptionsLike = { langs: string[]; processLocally?: boolean };
  interface SpeechRecognitionAlternativeLike {
    transcript: string;
    confidence: number;
  }
  interface SpeechRecognitionResultLike extends ArrayLike<SpeechRecognitionAlternativeLike> {
    readonly isFinal: boolean;
  }
  interface SpeechRecognitionEventLike extends Event {
    readonly resultIndex: number;
    readonly results: ArrayLike<SpeechRecognitionResultLike>;
  }
  interface SpeechRecognitionErrorEventLike extends Event {
    readonly error: string;
    readonly message: string;
  }
  interface SpeechRecognitionLike extends EventTarget {
    lang: string;
    continuous: boolean;
    interimResults: boolean;
    maxAlternatives: number;
    processLocally?: boolean;
    onstart: ((this: SpeechRecognitionLike, event: Event) => void) | null;
    onend: ((this: SpeechRecognitionLike, event: Event) => void) | null;
    onerror: ((this: SpeechRecognitionLike, event: SpeechRecognitionErrorEventLike) => void) | null;
    onresult: ((this: SpeechRecognitionLike, event: SpeechRecognitionEventLike) => void) | null;
    onspeechstart: ((this: SpeechRecognitionLike, event: Event) => void) | null;
    onspeechend: ((this: SpeechRecognitionLike, event: Event) => void) | null;
    start(): void;
    stop(): void;
    abort(): void;
  }
  interface SpeechRecognitionConstructorLike {
    new (): SpeechRecognitionLike;
    available?: (options: SpeechRecognitionOptionsLike) => Promise<SpeechRecognitionAvailability>;
    install?: (options: SpeechRecognitionOptionsLike) => Promise<boolean>;
  }
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructorLike;
    webkitSpeechRecognition?: SpeechRecognitionConstructorLike;
  }
  interface Navigator {
    brave?: { isBrave?: () => Promise<boolean> };
  }
}
