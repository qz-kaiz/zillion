import type { Question, QuestionBank } from '../core/model';
import entertainment from './genres/entertainment.json';
import food from './genres/food.json';
import landmarks from './genres/landmarks.json';
import local from './genres/local.json';
import nsfw from './genres/nsfw.json';
import scienceMath from './genres/science-math.json';
import wordplay from './genres/wordplay.json';
import world from './genres/world.json';

/** One JSON file per genre. Every question in a file carries that file's `genre:` tag. */
export interface GenreFile {
  genre: string;
  questions: Question[];
}

export const genreFiles: GenreFile[] = [
  food,
  entertainment,
  local,
  world,
  wordplay,
  landmarks,
  scienceMath,
  nsfw,
] as GenreFile[];

export const questionBank: QuestionBank = {
  version: 2,
  questions: genreFiles.flatMap((f) => f.questions),
};
