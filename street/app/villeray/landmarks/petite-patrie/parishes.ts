import type { Site } from "../index.ts";
import { ambroise } from "./ambroise.ts";
import { arsene } from "./arsene.ts";
import { beaubienCinema } from "./cinemaBeaubien.ts";
import { bibliotheque } from "./bibliotheque.ts";
import { consolata } from "./consolata.ts";
import { saintAmbroiseSchool } from "./saintAmbroiseSchool.ts";

export const parishes: Site[] = [beaubienCinema, ambroise, arsene, bibliotheque, consolata, saintAmbroiseSchool];
