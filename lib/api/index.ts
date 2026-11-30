import { createClient } from "@blacksands/client";
import { createItinerariesApi } from "@blacksands/client/itineraries";
import { COMMERCE_BASE_URL } from "@/lib/constants/commerce";
import { getToken } from "./auth";
import type { Site } from "@/lib/models";

export const client = createClient<Site>("southislandguide", { getToken, commerceBaseUrl: COMMERCE_BASE_URL });
export const itinerariesApi = createItinerariesApi("southislandguide", { getToken });
