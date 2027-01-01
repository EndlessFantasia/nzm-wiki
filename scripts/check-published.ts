import "./check-multiplier-index";
import { checkSkillIndex } from "./num-skills/project";
import { checkCatalog } from "./overlimit/catalog";
import { getOverlimitCatalog, getOverlimitPreviewCatalog } from "../lib/overlimit";
import { checkPerkPreview } from "./perks/project";

checkSkillIndex();
checkCatalog(getOverlimitCatalog(), process.cwd());
const preview = getOverlimitPreviewCatalog();
if (preview) checkCatalog(preview, process.cwd());
checkPerkPreview();
