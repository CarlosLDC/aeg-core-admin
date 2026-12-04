export type SparePartResponse = {
  id: number;
  code: string;
  description: string;
  quantity: number;
  unit: string;
  notes: string | null;
};

export type SparePartRequest = {
  code: string;
  description: string;
  quantity: number;
  unit: string | null;
  notes: string | null;
};
