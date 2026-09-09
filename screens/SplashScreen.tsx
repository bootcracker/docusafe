import {View, Text, StyleSheet} from "react-native";
import {LinearGradient} from "expo-linear-gradient";
import LogoDocuSafe from "../components/logo-docusafe";

const SplashScreen = () => {
  return (
    <LinearGradient
      colors={["#6A11CB", "#E95095"]}
      style={styles.container}
      start={{x: 0, y: 0}}
      end={{x: 1, y: 1}}
    >
      <View style={styles.logoContainer}>
        <LogoDocuSafe size={40} color="white" />
        <Text style={styles.logoText}>DocuSafe</Text>
      </View>
      <Text style={styles.tagline}>Organize. Proteja. Aceda.</Text>
      <Text style={styles.autoria}>Feito pela Mayongi Angola.</Text>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  logoContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
  },
  logoText: {
    fontSize: 32,
    fontWeight: "700",
    color: "white",
    marginLeft: 12,
  },
  tagline: {
    fontSize: 16,
    color: "white",
    opacity: 0.8,
  },
  autoria: {
    fontSize: 12,
    color: "white",
    opacity: 0.65,
    marginTop: 24,
  },
});

export default SplashScreen;
