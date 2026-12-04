import type { BankTemplate } from '@/pipeline/parse/types';
import { axisCardTemplate } from './axis-card';
import { axisSavingsTemplate } from './axis-savings';
import { bobSavingsTemplate } from './bob-savings';
import { federalSavingsTemplate } from './federal-savings';
import { hdfcCardTemplate } from './hdfc-card';
import { hdfcSavingsTemplate } from './hdfc-savings';
import { iciciCardTemplate } from './icici-card';
import { iciciSavingsTemplate } from './icici-savings';
import { idfcSavingsTemplate } from './idfc-savings';
import { indusindSavingsTemplate } from './indusind-savings';
import { kotakSavingsTemplate } from './kotak-savings';
import { sbiCardTemplate } from './sbi-card';
import { sbiSavingsTemplate } from './sbi-savings';
import { yesSavingsTemplate } from './yes-savings';

export const allTemplates: BankTemplate[] = [
  iciciSavingsTemplate,
  iciciCardTemplate,
  hdfcSavingsTemplate,
  hdfcCardTemplate,
  sbiSavingsTemplate,
  sbiCardTemplate,
  axisSavingsTemplate,
  axisCardTemplate,
  kotakSavingsTemplate,
  bobSavingsTemplate,
  federalSavingsTemplate,
  idfcSavingsTemplate,
  indusindSavingsTemplate,
  yesSavingsTemplate,
];
