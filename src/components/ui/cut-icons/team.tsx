import React from "react";
import { createCutIcon } from "./create-cut-icon";

/** Two people, one in front: the people who help run an account (Settings, Team). */
export default createCutIcon("CutTeam", ({ weight }) => <>
<path d="M7 5H10Q15 5 15 10Q15 15 10 15H7Z M21 7H22Q26 7 26 11Q26 15 22 15H21Z" fill="none" stroke="currentColor" strokeWidth={weight * 1.2} strokeLinejoin="round"/><path d="M3 28V19H13Q22 19 22 27V28H21Q19.6 28 19.6 26.6Q19.4 21.4 13 21.4H5.4V26.6Q5.4 28 4 28Z" fill="currentColor" fillRule="evenodd"/><path d="M23 19Q30 19 30 26V28" fill="none" stroke="currentColor" strokeWidth={weight * 1.2} strokeLinejoin="round"/>
</>);
