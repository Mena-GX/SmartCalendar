
import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export default function SignUpSuccessScreen({
  onContinue,
  email,
  buttonText = 'Continue to Home',
}) {
  const scale = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scale, {
        toValue: 1,
        friction: 5,
        tension: 80,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  return (
    <View style={styles.container}>
      <Animated.View
        style={[
          styles.content,
          {
            opacity,
            transform: [{ scale }],
          },
        ]}
      >
        {/* Success Icon */}
        <View style={styles.iconCircle}>
          <Ionicons
            name="checkmark"
            size={65}
            color="#FFFFFF"
          />
        </View>

        {/* Success Message */}
        <Text style={styles.title}>
          Account Created!
        </Text>

        <Text style={styles.subtitle}>
          Welcome to Smart Calendar!
        </Text>

        <Text style={styles.description}>
          Your account has been successfully created.
          You're all set to start organizing your schedule
          and connecting with friends.
        </Text>

        {email ? (
          <Text style={styles.email}>
            Account: {email}
          </Text>
        ) : null}

        {/* Continue Button */}
        <Pressable
          style={styles.button}
          onPress={onContinue}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>
            {buttonText}
          </Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 35,
  },

  content: {
    width: '100%',
    alignItems: 'center',
  },

  iconCircle: {
    width: 125,
    height: 125,
    borderRadius: 65,
    backgroundColor: '#4CAF50',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 30,
    elevation: 5,
  },

  title: {
    fontSize: 30,
    fontWeight: 'bold',
    color: '#222222',
    textAlign: 'center',
    marginBottom: 12,
  },

  subtitle: {
    fontSize: 19,
    fontWeight: '600',
    color: '#4CAF50',
    marginBottom: 18,
  },

  description: {
    fontSize: 16,
    color: '#666666',
    textAlign: 'center',
    lineHeight: 25,
    marginBottom: 20,
  },

  email: {
    fontSize: 14,
    color: '#444444',
    marginBottom: 25,
  },

  button: {
    width: '100%',
    backgroundColor: '#222222',
    borderRadius: 25,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 15,
  },

  buttonText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '600',
  },
});
