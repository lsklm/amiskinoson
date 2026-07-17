import axios from 'axios'

export async function getShowings({ date = 'today', refresh = false } = {}) {
  const response = await axios.get('/api/showings', {
    params: {
      theatreAreaId: '1004',
      date,
      refresh: refresh ? '1' : undefined,
    },
  })

  return response.data
}
