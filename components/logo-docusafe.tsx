import Svg, {Defs, G, Mask, Path, Rect} from "react-native-svg";

/**
 * Simbolo do DocuSafe: documento com um cadeado sobreposto ao canto inferior
 * direito. E' o mesmo desenho do icone da aplicacao e do logo da landing page —
 * mudar aqui obriga a regerar assets/icons/*.png.
 *
 * O cadeado e' recortado do documento por uma mascara, para as duas formas se
 * lerem separadas sobre qualquer fundo.
 */
type Props = {
  size?: number;
  color?: string;
};

const LogoDocuSafe = ({size = 40, color = "#FFFFFF"}: Props) => (
  <Svg width={size} height={size} viewBox="0 0 64 64">
    <Defs>
      <Mask id="corte">
        <Rect width="64" height="64" fill="#fff" />
        <G fill="#000" stroke="#000" strokeWidth="6" strokeLinejoin="round" strokeLinecap="round">
          <Rect x="34" y="39" width="18" height="14" rx="3.5" />
          <Path d="M38.2 39v-4.3a4.8 4.8 0 0 1 9.6 0V39" fill="#000" strokeWidth="9" />
        </G>
      </Mask>
    </Defs>

    <G
      mask="url(#corte)"
      fill="none"
      stroke={color}
      strokeWidth="3.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Path d="M20 9h11l13 13v27a5 5 0 0 1-5 5H20a5 5 0 0 1-5-5V14a5 5 0 0 1 5-5z" />
      <Path d="M31 9v13h13" />
      <Path d="M22 31h10" />
      <Path d="M22 39h7" />
    </G>

    <G fill={color} stroke={color} strokeLinecap="round">
      <Rect x="34" y="39" width="18" height="14" rx="3.5" stroke="none" />
      <Path d="M38.2 39v-4.3a4.8 4.8 0 0 1 9.6 0V39" fill="none" strokeWidth="3.6" />
    </G>
  </Svg>
);

export default LogoDocuSafe;
