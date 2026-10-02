import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text } from 'react-native';

export default function LoadingScreen({ onFinish }) {
  // Controls the fade animation
  const fadeAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    // Wait before fading out
    const timer = setTimeout(() => {
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 800,
        useNativeDriver: true,
      }).start(() => {
        // Go to the next screen
        onFinish();
      });
    }, 1200);

    // Clean up the timer
    return () => clearTimeout(timer);
  }, []);

  return (
    <Animated.View
      style={[
        styles.container,
        { opacity: fadeAnim },
      ]}
    >
      <Text style={styles.title}>Friend Calendar</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Main loading screen
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#ffffff',
  },

  // App title
  title: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#111111',
  },
});