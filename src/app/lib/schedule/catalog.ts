import {
  getMetadata,
  getSchedulableUnits,
  getThematicUnitById,
  getThematicUnitTopicById,
} from "wikistudy-enem-trails";

import { buildScheduleRequest, type ScheduleSettings } from "./request";
import type { DescribeUnit } from "./result";

/** Pedido com o conteúdo atual do pacote, sem o que já foi concluído. */
export function buildCatalogRequest(
  now: Date,
  settings: ScheduleSettings,
  doneIds: string[],
) {
  const { language } = settings;

  return buildScheduleRequest(
    now,
    getMetadata(language).version,
    getSchedulableUnits({ language, doneIds }),
    settings,
  );
}

/** O id é de um tópico ou, quando pré-requisito, de uma unidade temática. */
export const describeUnit: DescribeUnit = (id) => {
  const topic = getThematicUnitTopicById(id);

  if (topic) {
    return {
      title: topic.title,
      description: getThematicUnitById(topic.thematicUnitId)?.title,
      category: "Tópico",
    };
  }

  return {
    title: getThematicUnitById(id)?.title ?? id,
    category: "Pré-requisito",
  };
};
