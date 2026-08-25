import { z } from 'zod';

export const settingsSchema = z.object({
  highTemperature: z.number().finite().min(-40).max(100),
  lowTemperature: z.number().finite().min(-40).max(100),
  highHumidity: z.number().finite().min(0).max(100),
  lowHumidity: z.number().finite().min(0).max(100),
  lowLight: z.number().finite().min(0),
  highLight: z.number().finite().min(0),
  samplingIntervalSeconds: z.number().int().min(1).max(86_400),
  publishIntervalSeconds: z.number().int().min(1).max(86_400),
}).strict().superRefine((value, context) => {
  if (value.highTemperature <= value.lowTemperature) context.addIssue({ code: z.ZodIssueCode.custom, path: ['highTemperature'], message: 'must exceed lowTemperature' });
  if (value.highHumidity <= value.lowHumidity) context.addIssue({ code: z.ZodIssueCode.custom, path: ['highHumidity'], message: 'must exceed lowHumidity' });
  if (value.highLight <= value.lowLight) context.addIssue({ code: z.ZodIssueCode.custom, path: ['highLight'], message: 'must exceed lowLight' });
  if (value.publishIntervalSeconds < value.samplingIntervalSeconds) context.addIssue({ code: z.ZodIssueCode.custom, path: ['publishIntervalSeconds'], message: 'must be at least samplingIntervalSeconds' });
});

export type SettingsInput = z.infer<typeof settingsSchema>;
