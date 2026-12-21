import { useAssistant } from '../store/assistantStore'

/** Microphone toggle shared by the command bar and the assistant panel. */
export const useSpeech = () => useAssistant((s) => s.toggleMic)
