"use client";

import { useState } from "react";
import { ni, resolveVerb, getSimilarVerbs } from "gules";
import { useGules } from "@/providers/gules-provider";
import { flowTypes } from "@/types/gules-table-types";

export const initialFlow: flowTypes = {
  conjugations: null,
  inputValue: "",
  inputReq: "",
  showConjugations: false,
  foundVerb: null,
  termination: null,
  termEntrie: null,
  hasTargetCanonical1: null,
  hasTargetCanonical2: null,
  hasTargetAbundance1: null,
  hasTargetAbundance2: null,
  note_plain: null,
  note_ref: null,
  types: null,
  model: null,
  loading: false,
  suggestions: null,
  showButton: false,
  isButtonDisabled: false,
  showSuggestions: false,
  showHome: true,
  showSobre: false,
  showStatistic: false,
  showReviewButton: false,
  goThrough: false,
  enter: false,
  progress: 0,
  isDisabled: false,

  originalVerb: null,
  variationVerb: null,
  result: null,
  findedWord: null,
  similar: null,
  punct: null,

  variations: null,
  varHasVariations: false,
  varProcessedInput: null,
  varForcedVerb: false,
  varPrefixFounded: false,
  varMatchingAfixo: null,
  varConector: null,
  varOriginalInput: null,

  canonical: "canonical1",

  postReq: null,
};

export const useGulesReactFlow = () => {
  const [state, setState] = useState<flowTypes>(initialFlow);
  const { data } = useGules();

  const updateProgress = (n: number | null) => {
    setTimeout(() => {
      setState((prev) => ({ ...prev, progress: n }));
    }, 0);
  };

  const handleKeyDown = async (
    event: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    const inputValue = state.inputValue;

    if (event.key !== "Enter" || inputValue === "") {
      return;
    }

    event.preventDefault();

    if (!data) return;

    setState((prev) => ({
      ...prev,
      conjugations: null,
      loading: true,
      inputValue: "",
      inputReq: inputValue,
      showConjugations: false,
      showSuggestions: false,
      showButton: false,
      isButtonDisabled: false,
      showHome: false,
      showSobre: false,
      showStatistic: false,
      showReviewButton: false,
      goThrough: false,
      enter: false,
      progress: 25,
      isDisabled: true,
    }));

    setTimeout(() => {
      (event.target as HTMLInputElement).blur();
    }, 0);

    setTimeout(() => {
      processEnter(inputValue, false);
    }, 0);
  };

  const processEnter = async (inputValue: string, goThrough: boolean) => {
    if (!data) {
      setState((prev) => ({
        ...prev,
        loading: false,
        isDisabled: false,
      }));
      return;
    }

    const normalizedInputValue = ni(inputValue);

    let suggestions: Awaited<ReturnType<typeof getSimilarVerbs>>;

    try {
      suggestions = await getSimilarVerbs(normalizedInputValue, data);
    } catch (error) {
      console.error("Erro ao buscar verbos semelhantes:", error);

      setState((prev) => ({
        ...prev,
        loading: false,
        isDisabled: false,
        showButton: true,
      }));

      return;
    }

    setState((prev) => ({
      ...prev,
      suggestions,

      foundVerb: null,
      termination: null,
      termEntrie: null,
      hasTargetCanonical1: null,
      hasTargetCanonical2: null,
      hasTargetAbundance1: null,
      hasTargetAbundance2: null,
      note_plain: null,
      note_ref: null,
      types: null,
      model: null,

      originalVerb: null,
      variationVerb: null,
      result: null,
      findedWord: null,
      similar: null,
      punct: null,

      variations: null,
      varHasVariations: false,
      varProcessedInput: null,
      varForcedVerb: false,
      varPrefixFounded: false,
      varMatchingAfixo: null,
      varConector: null,
      varOriginalInput: null,

      canonical: "canonical1",
    }));

    if (normalizedInputValue.trim() === "") {
      setState((prev) => ({
        ...prev,
        showHome: true,
        loading: false,
        isDisabled: false,
      }));

      updateProgress(100);
      return;
    }

    let apiResponse: Awaited<ReturnType<typeof resolveVerb>>;

    try {
      apiResponse = await resolveVerb(normalizedInputValue, data);
    } catch (error) {
      console.error("Erro ao resolver verbo:", error);

      setState((prev) => ({
        ...prev,
        loading: false,
        isDisabled: false,
        showButton: true,
      }));

      return;
    }

    const originalVerb = apiResponse.originalVerb;
    const variationVerb = apiResponse.variationVerb;

    if (normalizedInputValue !== "") {
      setState((prev) => ({
        ...prev,
        originalVerb,
        variationVerb,
      }));
    }

    if (originalVerb === null && variationVerb === null) {
      setState((prev) => ({
        ...prev,
        loading: false,
        showButton: true,
        isDisabled: false,
      }));

      updateProgress(100);
      return;
    }

    const puncts =
      apiResponse.originalVerb?.punct ||
      apiResponse.variationVerb?.punct ||
      null;

    if (originalVerb !== null || variationVerb !== null) {
      setState((prev) => ({
        ...prev,
        punct: puncts,
      }));
    }

    if (puncts !== null) {
      setState((prev) => ({
        ...prev,
        loading: false,
        showButton: true,
        punct: puncts,
        foundVerb:
          apiResponse.originalVerb?.findedWord ||
          apiResponse.variationVerb?.findedWord,
        isDisabled: false,
      }));

      updateProgress(100);
      return;
    }

    // isValidVerb returns
    let result = "";
    let findedWord = "";
    let similar = null;
    let punct = null;
    let variations = null;
    let varHasVariations = false;
    let varForcedVerb = false;
    let varProcessedInput = null;
    let varOriginalInput = null;
    let varPrefixFounded = false;
    let varMatchingAfixo = null;
    let varConector = null;

    if (variationVerb !== null && originalVerb === null) {
      result = "variationVerb";
      findedWord = apiResponse.variationVerb.findedWord;
      similar = apiResponse.variationVerb.similar;
      variations = apiResponse.variationVerb.variations;
      punct = apiResponse.variationVerb.punct;

      varHasVariations = apiResponse.variationVerb.variations.hasVariations;
      varForcedVerb = apiResponse.variationVerb.variations.forcedVerb;
      varProcessedInput = apiResponse.variationVerb.variations.processedInput;
      varOriginalInput = apiResponse.variationVerb.variations.originalInput;
      varPrefixFounded = apiResponse.variationVerb.variations.prefixFounded;
      varMatchingAfixo = apiResponse.variationVerb.variations.matchingAfixo;
      varConector = apiResponse.variationVerb.variations.conector;

      setState((prev) => ({
        ...prev,
        inputReq: inputValue,
        loading: false,
        showButton: true,

        result,
        findedWord,
        similar,
        variations,
        punct,

        varHasVariations,
        varForcedVerb,
        varProcessedInput,
        varOriginalInput,
        varPrefixFounded,
        varMatchingAfixo,
        varConector,

        foundVerb: findedWord,
        isDisabled: false,
      }));

      updateProgress(100);
      return;
    }

    if (originalVerb !== null && variationVerb === null) {
      result = "originalVerb";
      findedWord = apiResponse.originalVerb.findedWord;
      similar = apiResponse.originalVerb.similar;
      variations = apiResponse.originalVerb.variations;
      punct = apiResponse.originalVerb.punct;

      varHasVariations = apiResponse.originalVerb.variations.hasVariations;
      varForcedVerb = apiResponse.originalVerb.variations.forcedVerb;
      varProcessedInput = apiResponse.originalVerb.variations.processedInput;
      varOriginalInput = apiResponse.originalVerb.variations.originalInput;
      varPrefixFounded = apiResponse.originalVerb.variations.prefixFounded;
      varMatchingAfixo = apiResponse.originalVerb.variations.matchingAfixo;
      varConector = apiResponse.originalVerb.variations.conector;

      updateProgress(50);

      if (similar !== null && !goThrough) {
        setState((prev) => ({
          ...prev,
          inputReq: inputValue,
          loading: false,
          showButton: true,

          result,
          findedWord,
          similar,
          variations,
          punct,

          varHasVariations,
          varForcedVerb,
          varProcessedInput,
          varOriginalInput,
          varPrefixFounded,
          varMatchingAfixo,
          varConector,

          foundVerb: findedWord,
          isDisabled: false,
        }));

        updateProgress(100);
        return;
      }

      updateProgress(75);

      const conjData = apiResponse.conjugation;
      const propsOfWord = conjData!.propOfVerb;
      const conjugations = conjData!.conjugations;

      setState((prev) => ({
        ...prev,
        termination: propsOfWord.termination,
        termEntrie: propsOfWord.termEntrie,
        hasTargetCanonical1: propsOfWord.hasTargetCanonical1,
        hasTargetCanonical2: propsOfWord.hasTargetCanonical2,
        hasTargetAbundance1: propsOfWord.hasTargetAbundance1,
        hasTargetAbundance2: propsOfWord.hasTargetAbundance2,
        types: propsOfWord.types,
        note_plain: propsOfWord.note_plain,
        note_ref: propsOfWord.note_ref,
        afixo: propsOfWord.afixo,
        model: propsOfWord.model,

        showReviewButton: true,
        goThrough: false,

        result,
        findedWord,
        similar,
        variations,
        punct,

        varHasVariations,
        varForcedVerb,
        varProcessedInput,
        varOriginalInput,
        varPrefixFounded,
        varMatchingAfixo,
        varConector,

        foundVerb: findedWord,
      }));

      setState((prev) => ({
        ...prev,
        conjugations,
        loading: false,
        showConjugations: true,
        isDisabled: false,
      }));

      updateProgress(100);
      return;
    }

    updateProgress(null);

    setState((prev) => ({
      ...prev,
      isDisabled: false,
    }));

    return;
  };

  return {
    state,
    setState,
    handleKeyDown,
    processEnter,
  };
};
