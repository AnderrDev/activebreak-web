/** Success body of every API response (guide §4). */
export interface ApiSuccess<T> {
  success: true;
  message: string;
  data: T;
}

/** Error body of every API response. `errors` is always an array (empty for business-rule errors). */
export interface ApiFailure {
  success: false;
  message: string;
  errors: string[];
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;
