// Writes the question bank as the two sheet tables (scripts/questions/sheet-data/
// questions.csv and answers.csv), with current estimates and flags. Use it to
// seed a new Google Sheet; after that, edit the sheet and run sheet:import.
// Run with: npm run sheet:export
import { questionBank } from '../../src/content';
import { toSheet } from './sheet';
import { writeSheetFiles, SHEET_DIR } from './sheet-io';

const { questions, answers } = toSheet(questionBank.questions);
writeSheetFiles(questions, answers);
const flagged = questions.filter((q) => q.Flags).length;
console.log(`${questions.length} questions, ${answers.length} answers -> ${SHEET_DIR}/ (${flagged} flagged)`);
