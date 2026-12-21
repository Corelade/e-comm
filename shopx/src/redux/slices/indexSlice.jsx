import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";


export const getIndex = createAsyncThunk(
  "getIndex",
  async () => {
    const url = import.meta.env.VITE_API_URL;
    const token = localStorage.getItem("authToken");

    // Only send a token if there is one: DRF rejects an invalid token (e.g. "Token null")
    // with 401 even on public views, which would hide the marketplace from visitors.
    const request = (withToken) => fetch(url, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        ...(withToken ? { "Authorization": `Token ${token}` } : {}),
      },
    });

    // Let failures reject the thunk — returning the Error as a payload would
    // resolve as `fulfilled` with a non-serializable value and hide the failure.
    let response = await request(!!token);
    if (response.status === 401 && token) {
      // stale token (logged out elsewhere): forget it and load the page as a visitor
      localStorage.removeItem("authToken");
      response = await request(false);
    }
    return await response.json();
  }
);

export const indexSlice = createSlice({
  name: 'index',
  initialState: {
    loading: true,
    is_authenticated: false,
    storeName: null,
    user: null,
    stats: { products: 0, cheapest: null },
    error: null
  },
  reducers: {

  },
  extraReducers: (builder) => {
    builder.addCase(getIndex.pending, (state) => {
      state.loading = true
    });
    builder.addCase(getIndex.rejected, (state, action) => {
      state.loading = false
      state.error = action.error?.message ?? 'Could not reach the server'
    });
    builder.addCase(getIndex.fulfilled, (state, action) => {
      state.loading = false
      state.error = null
      state.is_authenticated = action.payload?.is_authenticated ?? false
      state.storeName = action.payload?.user?.business
      state.user = action.payload?.user ?? null
      state.stats = action.payload?.stats ?? { products: 0, cheapest: null }
    });

  }
})

export default indexSlice.reducer;
