"use strict";
/**
 * Import function triggers from their respective submodules:
 *
 * import {onCall} from "firebase-functions/v2/https";
 * import {onDocumentWritten} from "firebase-functions/v2/firestore";
 *
 * See a full list of supported triggers at https://firebase.google.com/docs/functions
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.cancelPastAppointments = exports.exchangeCalendarToken = void 0;
// Export all cloud functions
var exchangeCalendarToken_1 = require("./exchangeCalendarToken");
Object.defineProperty(exports, "exchangeCalendarToken", { enumerable: true, get: function () { return exchangeCalendarToken_1.exchangeCalendarToken; } });
var scheduledCancel_1 = require("./scheduledCancel");
Object.defineProperty(exports, "cancelPastAppointments", { enumerable: true, get: function () { return scheduledCancel_1.cancelPastAppointments; } });
//# sourceMappingURL=index.js.map