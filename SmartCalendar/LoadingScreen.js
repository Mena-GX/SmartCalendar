import React, { useEffect, useRef } from 'react';
import {
  Animated,
  StyleSheet,
  View,
} from 'react-native';

import * as Haptics from 'expo-haptics';

export default function LoadingScreen({ onFinish }) {
  const letters = 'Friend Calendar'.split('');

  // One animation value for each letter
  const letterAnimations = useRef(
    letters.map(() => new Animated.Value(0))
  ).current;

  // Controls fade out
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    // Faster wave from left to right
    const waveAnimation = Animated.stagger(
      70,
      letterAnimations.map((animation) =>
        Animated.sequence([
          Animated.timing(animation, {
            toValue: -18,
            duration: 100,
            useNativeDriver: true,
          }),

          Animated.timing(animation, {
            toValue: 0,
            duration: 100,
            useNativeDriver: true,
          }),
        ])
      )
    );

    waveAnimation.start();

    // Light haptic follows each letter
    const hapticTimers = letters.map((letter, index) => {
      return setTimeout(() => {
        if (letter !== ' ') {
          Haptics.selectionAsync();
        }
      }, (index * 70) + 100);
    });

    // Fade into login screen
    const fadeTimer = setTimeout(() => {
      Animated.timing(opacity, {
        toValue: 0,
        duration: 550,
        useNativeDriver: true,
      }).start(() => {
        onFinish();
      });
    }, 1500);

    // Clean up timers
    return () => {
      hapticTimers.forEach(clearTimeout);
      clearTimeout(fadeTimer);
    };
  }, []);

  return (
    <Animated.View
      style={[
        styles.container,
        { opacity },
      ]}
    >
      <View style={styles.titleContainer}>
        {letters.map((letter, index) => (
          <Animated.Text
            key={index}
            style={[
              styles.title,
              {
                transform: [
                  {
                    translateY: letterAnimations[index],
                  },
                ],
              },
            ]}
          >
            {letter === ' ' ? '\u00A0' : letter}
          </Animated.Text>
        ))}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Main loading screen
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Keeps title on one line
  titleContainer: {
    flexDirection: 'row',
  },

  // Title style
  title: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#111111',
  },
});