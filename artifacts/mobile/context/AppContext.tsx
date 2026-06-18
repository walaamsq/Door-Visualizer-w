import React, { createContext, useContext, useState, useCallback } from "react";
import type { OpeningBox } from "@/services/gemini";

export type { OpeningBox };

export interface DimAnalysis {
  width: number;
  height: number;
  openingType: string;
}

export interface AnalysisDetails {
  houseStyle: string;
  facadeColor: string;
  arabicExplanation: string;
  aiRecommendedDoor: string;
  confidence: number;
  confidenceReason: string;
  garageDetected: boolean;
}

export interface PriceBreakdown {
  doorPrice: number;
  motorPrice: number;
  customizationPrice: number;
  windowPrice: number;
  framePrice: number;
  installationPrice: number;
  total: number;
}

export interface AppState {
  originalImageUri: string | null;
  originalImageBase64: string | null;
  dimensions: DimAnalysis | null;
  openingBox: OpeningBox | null;
  analysisDetails: AnalysisDetails | null;
  selectedDoor: string | null;
  selectedColor: string;
  selectedWindowStyle: string;
  selectedMotor: string;
  generatedImageBase64: string | null;
  aiRecommendation: string | null;
  matchScore: number;
  estimatedPrice: PriceBreakdown | null;
  quoteSubmitted: boolean;
}

interface AppContextValue extends AppState {
  setOriginalImage: (uri: string, base64: string) => void;
  setDimensions: (d: DimAnalysis) => void;
  setOpeningBox: (box: OpeningBox) => void;
  setAnalysisDetails: (details: AnalysisDetails) => void;
  setSelectedDoor: (key: string) => void;
  setSelectedColor: (c: string) => void;
  setSelectedWindowStyle: (s: string) => void;
  setSelectedMotor: (m: string) => void;
  setGeneratedImage: (base64: string) => void;
  clearGeneratedImage: () => void;
  setRecommendation: (text: string, score: number) => void;
  setEstimatedPrice: (p: PriceBreakdown) => void;
  setQuoteSubmitted: (v: boolean) => void;
  resetFlow: () => void;
}

const initialState: AppState = {
  originalImageUri: null,
  originalImageBase64: null,
  dimensions: null,
  openingBox: null,
  analysisDetails: null,
  selectedDoor: null,
  selectedColor: "أبيض",
  selectedWindowStyle: "مسطر",
  selectedMotor: "قياسي",
  generatedImageBase64: null,
  aiRecommendation: null,
  matchScore: 0,
  estimatedPrice: null,
  quoteSubmitted: false,
};

const AppContext = createContext<AppContextValue>({} as AppContextValue);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(initialState);

  const setOriginalImage = useCallback((uri: string, base64: string) => {
    setState((prev) => ({ ...prev, originalImageUri: uri, originalImageBase64: base64 }));
  }, []);

  const setDimensions = useCallback((d: DimAnalysis) => {
    setState((prev) => ({ ...prev, dimensions: d }));
  }, []);

  const setOpeningBox = useCallback((box: OpeningBox) => {
    setState((prev) => ({ ...prev, openingBox: box }));
  }, []);

  const setAnalysisDetails = useCallback((details: AnalysisDetails) => {
    setState((prev) => ({ ...prev, analysisDetails: details }));
  }, []);

  const setSelectedDoor = useCallback((key: string) => {
    setState((prev) => ({ ...prev, selectedDoor: key }));
  }, []);

  const setSelectedColor = useCallback((c: string) => {
    setState((prev) => ({ ...prev, selectedColor: c }));
  }, []);

  const setSelectedWindowStyle = useCallback((s: string) => {
    setState((prev) => ({ ...prev, selectedWindowStyle: s }));
  }, []);

  const setSelectedMotor = useCallback((m: string) => {
    setState((prev) => ({ ...prev, selectedMotor: m }));
  }, []);

  const setGeneratedImage = useCallback((base64: string) => {
    setState((prev) => ({ ...prev, generatedImageBase64: base64 }));
  }, []);

  const clearGeneratedImage = useCallback(() => {
    setState((prev) => ({ ...prev, generatedImageBase64: null }));
  }, []);

  const setRecommendation = useCallback((text: string, score: number) => {
    setState((prev) => ({ ...prev, aiRecommendation: text, matchScore: score }));
  }, []);

  const setEstimatedPrice = useCallback((p: PriceBreakdown) => {
    setState((prev) => ({ ...prev, estimatedPrice: p }));
  }, []);

  const setQuoteSubmitted = useCallback((v: boolean) => {
    setState((prev) => ({ ...prev, quoteSubmitted: v }));
  }, []);

  const resetFlow = useCallback(() => {
    setState(initialState);
  }, []);

  return (
    <AppContext.Provider
      value={{
        ...state,
        setOriginalImage,
        setDimensions,
        setOpeningBox,
        setAnalysisDetails,
        setSelectedDoor,
        setSelectedColor,
        setSelectedWindowStyle,
        setSelectedMotor,
        setGeneratedImage,
        clearGeneratedImage,
        setRecommendation,
        setEstimatedPrice,
        setQuoteSubmitted,
        resetFlow,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}
