import { createSlice, type PayloadAction } from '@reduxjs/toolkit'

/*  LA ALERTA QUE HAY QUE ENSEÑAR EN EL CROQUIS
 *
 *  Al abrir un aviso de la campana (components/Inbox) cuya mesa sigue ocupada, la campana lo pide aquí y lleva al panel
 *  en vivo; el visor de mesas (components/TablesViewer) lo lee: elige el local, marca la mesa y pone a su lado un
 *  recuadro con la foto principal de la alerta. Se quita al cerrar el recuadro.
 *  Va en el estado global porque la campana y el visor no se conocen: la campana vive en todas las pantallas y el visor
 *  solo en el panel en vivo, que puede montarse después de pedirlo.
 */

// AlertFocus = «la alerta a enseñar»: id (el del aviso: cambia con cada petición, aunque sea la misma mesa), local,
// mesa (su etiqueta), foto, qué es (categoría y título) y cuándo
export type AlertFocus = {
  id: string
  establishment: string
  table: string
  image: string | null
  category: string | null
  title: string
  at: string
}

type AlertFocusState = { focus: AlertFocus | null }

const initialState: AlertFocusState = { focus: null }

export const alertFocusSlice = createSlice({
  name: 'alertFocus',
  initialState,
  reducers: {
    // alertFocused = «enseña esta alerta en el croquis»
    alertFocused: (state, action: PayloadAction<AlertFocus>) => {
      state.focus = action.payload
    },
    // alertFocusCleared = «ya está vista»: se quita el recuadro
    alertFocusCleared: state => {
      state.focus = null
    },
  },
})

export const { alertFocused, alertFocusCleared } = alertFocusSlice.actions
